import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import { z } from 'zod';
import { isDatabaseConnected } from '../db/connect.js';
import { ProjectModel, type ProjectDocument } from '../models/Project.js';
import { getRequestUser } from '../utils/auth.js';

const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(80),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(80),
});

const inviteSchema = z.object({
  email: z.string().trim().email('Valid collaborator email is required.'),
  role: z.enum(['owner', 'editor', 'viewer']).default('editor'),
});

const roleUpdateSchema = z.object({
  email: z.string().trim().email().optional(),
  userId: z.string().trim().min(1).optional(),
  role: z.enum(['owner', 'editor', 'viewer']),
});

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `project-${Date.now()}`;
}

async function findProjectBySlugOrId(slugOrId: string): Promise<ProjectDocument | null> {
  const clean = slugOrId.trim();
  if (!clean) return null;
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await ProjectModel.findById(clean);
    if (byId) return byId;
  }
  return ProjectModel.findOne({ slug: clean });
}

function serializeProject(p: ProjectDocument) {
  return {
    id: p._id.toString(),
    slug: p.slug,
    name: p.name,
    ownerId: p.ownerId,
    ownerEmail: p.ownerEmail,
    collaborators: p.collaborators,
    collaboratorsCount: p.collaborators?.length || 1,
    updatedAt: p.updatedAt,
  };
}

function hasProjectAccess(project: ProjectDocument, userId: string, email: string): boolean {
  const lower = email.toLowerCase();
  return (
    project.ownerId === userId ||
    project.ownerEmail === lower ||
    project.collaborators.some((c) => c.userId === userId || c.email.toLowerCase() === lower)
  );
}

export async function registerProjectRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.send({ projects: [] });
    }

    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }

    const projects = await ProjectModel.find({
      $or: [
        { ownerId: authUser.userId },
        { ownerEmail: authUser.email.toLowerCase() },
        { 'collaborators.email': authUser.email.toLowerCase() },
      ],
    })
      .sort({ updatedAt: -1 })
      .lean();

    return reply.send({
      projects: projects.map((p) => ({
        id: p._id.toString(),
        slug: p.slug,
        name: p.name,
        ownerId: p.ownerId,
        ownerEmail: p.ownerEmail,
        collaboratorsCount: p.collaborators?.length || 1,
        updatedAt: p.updatedAt,
      })),
    });
  });

  app.post('/api/projects', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply
        .status(503)
        .send({ error: 'Database is not connected yet.' });
    }

    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }

    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid project name.',
      });
    }

    let slug = slugify(parsed.data.name);
    const existing = await ProjectModel.findOne({ slug }).lean();
    if (existing) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const project = await ProjectModel.create({
      slug,
      name: parsed.data.name,
      ownerId: authUser.userId,
      ownerEmail: authUser.email.toLowerCase(),
      collaborators: [
        {
          userId: authUser.userId,
          name: authUser.name,
          email: authUser.email.toLowerCase(),
          avatarColor: '#6366F1',
          role: 'owner',
        },
      ],
    });

    return reply.status(201).send({
      project: serializeProject(project),
    });
  });

  app.get('/api/projects/:slugOrId', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (!hasProjectAccess(project, authUser.userId, authUser.email)) {
      return reply.status(403).send({ error: 'Access denied.' });
    }
    return reply.send({ project: serializeProject(project) });
  });

  app.patch('/api/projects/:slugOrId', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = updateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid project name.',
      });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (project.ownerId !== authUser.userId) {
      return reply.status(403).send({ error: 'Only the project owner can rename it.' });
    }
    project.name = parsed.data.name;
    await project.save();
    return reply.send({ project: serializeProject(project) });
  });

  app.delete('/api/projects/:slugOrId', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (project.ownerId !== authUser.userId) {
      return reply.status(403).send({ error: 'Only the project owner can delete it.' });
    }
    await project.deleteOne();
    return reply.send({ ok: true });
  });

  app.post('/api/projects/:slugOrId/invites', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid invite request.',
      });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (project.ownerId !== authUser.userId) {
      return reply.status(403).send({ error: 'Only the project owner can invite members.' });
    }

    const cleanEmail = parsed.data.email.toLowerCase();
    const existingIdx = project.collaborators.findIndex(
      (c) => c.email.toLowerCase() === cleanEmail,
    );

    if (existingIdx >= 0) {
      project.collaborators[existingIdx].role = parsed.data.role;
    } else {
      const localName = cleanEmail.split('@')[0] || 'Collaborator';
      const displayName = localName
        .split(/[._-]/)
        .filter(Boolean)
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join(' ');
      const palette = ['#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6'];
      project.collaborators.push({
        userId: `invited-${Date.now()}`,
        name: displayName || cleanEmail,
        email: cleanEmail,
        avatarColor: palette[project.collaborators.length % palette.length],
        role: parsed.data.role,
      });
    }

    await project.save();
    return reply.send({ project: serializeProject(project) });
  });

  app.patch('/api/projects/:slugOrId/collaborators', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = roleUpdateSchema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.email && !parsed.data.userId)) {
      return reply.status(400).send({ error: 'Specify collaborator email or userId and role.' });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (project.ownerId !== authUser.userId) {
      return reply.status(403).send({ error: 'Only the project owner can change roles.' });
    }

    const target = project.collaborators.find(
      (c) =>
        (parsed.data.userId && c.userId === parsed.data.userId) ||
        (parsed.data.email && c.email.toLowerCase() === parsed.data.email.toLowerCase()),
    );
    if (!target) {
      return reply.status(404).send({ error: 'Collaborator not found.' });
    }
    target.role = parsed.data.role;
    await project.save();
    return reply.send({ project: serializeProject(project) });
  });

  app.delete('/api/projects/:slugOrId/collaborators/:target', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const { slugOrId, target } = req.params as { slugOrId: string; target: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    if (project.ownerId !== authUser.userId) {
      return reply.status(403).send({ error: 'Only the project owner can revoke access.' });
    }
    const decoded = decodeURIComponent(target).toLowerCase();
    project.collaborators = project.collaborators.filter(
      (c) => c.userId !== target && c.email.toLowerCase() !== decoded && c.userId !== project.ownerId,
    );
    await project.save();
    return reply.send({ project: serializeProject(project) });
  });
}
