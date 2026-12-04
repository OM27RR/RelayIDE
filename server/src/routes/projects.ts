import type { FastifyInstance } from 'fastify';
import mongoose from 'mongoose';
import * as Y from 'yjs';
import { z } from 'zod';
import type { FileNode } from '@devsync/shared';
import { isDatabaseConnected } from '../db/connect.js';
import { ProjectModel, type ProjectDocument } from '../models/Project.js';
import { ProjectFileModel } from '../models/ProjectFile.js';
import { UserModel } from '../models/User.js';
import { YjsDocumentModel } from '../models/YjsDocument.js';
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

const respondInviteSchema = z.object({
  action: z.enum(['accept', 'decline']),
});

const fileNodeSchema = z.object({
  id: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(160),
  type: z.enum(['file', 'folder']),
  parentId: z.string().trim().min(1).max(160).nullable(),
  language: z.string().trim().max(40).optional(),
  updatedAt: z.string().optional(),
  ownerId: z.string().optional(),
  ownerName: z.string().optional(),
  removedUserIds: z.array(z.string()).optional(),
  visibility: z.enum(['shared', 'private']).optional(),
});

const upsertFileSchema = z.object({
  node: fileNodeSchema,
  content: z.string().max(1_000_000).optional(),
});

const batchFilesSchema = z.object({
  files: z.array(fileNodeSchema).max(500),
  fileContents: z.record(z.string().max(1_000_000)).optional(),
});

const updateFileContentSchema = z.object({
  content: z.string().max(1_000_000),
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
  const acceptedCount =
    p.collaborators?.filter((c) => c.status !== 'pending').length || 1;
  return {
    id: p._id.toString(),
    slug: p.slug,
    name: p.name,
    ownerId: p.ownerId,
    ownerEmail: p.ownerEmail,
    collaborators: p.collaborators,
    collaboratorsCount: acceptedCount,
    updatedAt: p.updatedAt,
  };
}

function getUserProjectRole(
  project: ProjectDocument,
  userId: string,
  email: string,
): 'owner' | 'editor' | 'viewer' | null {
  const lower = email.toLowerCase();
  if (project.ownerId === userId || project.ownerEmail === lower) {
    return 'owner';
  }
  const match = project.collaborators.find(
    (c) =>
      c.status !== 'pending' &&
      (c.userId === userId || c.email.toLowerCase() === lower),
  );
  return match?.role ?? null;
}

function findPendingCollaborator(
  project: ProjectDocument,
  userId: string,
  email: string,
) {
  const lower = email.toLowerCase();
  return project.collaborators.find(
    (c) =>
      c.status === 'pending' &&
      (c.userId === userId || c.email.toLowerCase() === lower),
  );
}

function hasProjectAccess(project: ProjectDocument, userId: string, email: string): boolean {
  return getUserProjectRole(project, userId, email) !== null;
}

async function backfillProjectFilesFromYjs(projectSlug: string): Promise<void> {
  const wsDoc = await YjsDocumentModel.findOne({ docName: `workspace:${projectSlug}` }).lean();
  if (!wsDoc?.state) return;

  const ydoc = new Y.Doc();
  try {
    Y.applyUpdate(ydoc, new Uint8Array(wsDoc.state));
    const filesMap = ydoc.getMap<FileNode>('files');
    const nodes = Array.from(filesMap.values());
    if (nodes.length === 0) return;

    for (const node of nodes) {
      if (!node?.id || !node?.name) continue;
      let content = '';
      if (node.type === 'file') {
        const fileDocRecord = await YjsDocumentModel.findOne({
          docName: `file:${projectSlug}:${node.id}`,
        }).lean();
        if (fileDocRecord?.state) {
          const fileYdoc = new Y.Doc();
          try {
            Y.applyUpdate(fileYdoc, new Uint8Array(fileDocRecord.state));
            content = fileYdoc.getText('monaco').toString();
          } finally {
            fileYdoc.destroy();
          }
        }
      }
      await ProjectFileModel.findOneAndUpdate(
        { projectSlug, nodeId: node.id },
        {
          $setOnInsert: {
            projectSlug,
            nodeId: node.id,
            name: node.name,
            type: node.type,
            parentId: node.parentId ?? null,
            language: node.language,
            content,
            ownerId: node.ownerId,
            ownerName: node.ownerName,
            removedUserIds: node.removedUserIds ?? [],
          },
        },
        { upsert: true },
      );
    }
  } finally {
    ydoc.destroy();
  }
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

    const lower = authUser.email.toLowerCase();
    const projects = await ProjectModel.find({
      $or: [
        { ownerId: authUser.userId },
        { ownerEmail: lower },
        {
          collaborators: {
            $elemMatch: {
              email: lower,
              status: { $ne: 'pending' },
            },
          },
        },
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
        collaboratorsCount:
          p.collaborators?.filter((c) => c.status !== 'pending').length || 1,
        updatedAt: p.updatedAt,
      })),
    });
  });

  app.get('/api/projects/invites/pending', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.send({ invites: [] });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const lower = authUser.email.toLowerCase();
    const projects = await ProjectModel.find({
      collaborators: {
        $elemMatch: {
          status: 'pending',
          $or: [{ email: lower }, { userId: authUser.userId }],
        },
      },
    })
      .sort({ updatedAt: -1 })
      .lean();

    const invites = projects
      .map((p) => {
        const entry = p.collaborators?.find(
          (c) =>
            c.status === 'pending' &&
            (c.email.toLowerCase() === lower || c.userId === authUser.userId),
        );
        if (!entry) return null;
        const owner = p.collaborators?.find(
          (c) => c.role === 'owner' || c.userId === p.ownerId,
        );
        return {
          projectId: p._id.toString(),
          projectSlug: p.slug,
          projectName: p.name,
          ownerName: owner?.name || p.ownerEmail,
          ownerEmail: p.ownerEmail,
          role: entry.role,
          invitedAt: (p.updatedAt ?? p.createdAt ?? new Date()).toISOString(),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return reply.send({ invites });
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
          status: 'accepted',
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
      const pending = findPendingCollaborator(
        project,
        authUser.userId,
        authUser.email,
      );
      if (pending) {
        const owner = project.collaborators.find(
          (c) => c.role === 'owner' || c.userId === project.ownerId,
        );
        return reply.status(403).send({
          error: 'Please accept your project invitation first.',
          pendingInvite: {
            projectId: project._id.toString(),
            projectSlug: project.slug,
            projectName: project.name,
            ownerName: owner?.name || project.ownerEmail,
            ownerEmail: project.ownerEmail,
            role: pending.role,
            invitedAt: (project.updatedAt ?? new Date()).toISOString(),
          },
        });
      }
      return reply.status(403).send({ error: 'Access denied.' });
    }
    const lowerEmail = authUser.email.toLowerCase();
    const invitedMatch = project.collaborators.find(
      (c) =>
        c.email.toLowerCase() === lowerEmail &&
        (c.userId.startsWith('invited-') || c.userId !== authUser.userId),
    );
    if (invitedMatch) {
      invitedMatch.userId = authUser.userId;
      if (authUser.name) invitedMatch.name = authUser.name;
      await project.save();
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
    if (
      project.ownerId !== authUser.userId &&
      project.ownerEmail !== authUser.email.toLowerCase()
    ) {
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
    if (project.ownerId !== authUser.userId && project.ownerEmail !== authUser.email.toLowerCase()) {
      return reply.status(403).send({ error: 'Only the project owner can delete it.' });
    }
    await ProjectFileModel.deleteMany({ projectSlug: project.slug });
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
    if (
      project.ownerId !== authUser.userId &&
      project.ownerEmail !== authUser.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Only the project owner can invite members.' });
    }

    const cleanEmail = parsed.data.email.toLowerCase();
    if (cleanEmail === project.ownerEmail) {
      return reply.status(400).send({
        error: 'You are already the owner of this project.',
      });
    }

    const registeredUser = await UserModel.findOne({ email: cleanEmail })
      .select('name email avatarColor')
      .lean();
    if (!registeredUser) {
      return reply.status(404).send({
        error: `No DevSync account found for ${cleanEmail}. Ask them to sign up first before inviting.`,
      });
    }

    const existingIdx = project.collaborators.findIndex(
      (c) => c.email.toLowerCase() === cleanEmail,
    );

    if (existingIdx >= 0) {
      project.collaborators[existingIdx].role = parsed.data.role;
      project.collaborators[existingIdx].userId = registeredUser._id.toString();
      project.collaborators[existingIdx].name =
        registeredUser.name || project.collaborators[existingIdx].name;
      project.collaborators[existingIdx].avatarColor =
        registeredUser.avatarColor || project.collaborators[existingIdx].avatarColor;
      if (!project.collaborators[existingIdx].status) {
        project.collaborators[existingIdx].status = 'pending';
      }
    } else {
      project.collaborators.push({
        userId: registeredUser._id.toString(),
        name: registeredUser.name || cleanEmail,
        email: cleanEmail,
        avatarColor: registeredUser.avatarColor || '#6366F1',
        role: parsed.data.role,
        status: 'pending',
      });
    }

    await project.save();
    return reply.send({ project: serializeProject(project) });
  });

  app.post('/api/projects/:slugOrId/invites/respond', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = respondInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Specify action: accept or decline.' });
    }

    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }

    const lower = authUser.email.toLowerCase();
    const idx = project.collaborators.findIndex(
      (c) => c.email.toLowerCase() === lower || c.userId === authUser.userId,
    );
    if (idx === -1) {
      return reply.status(404).send({ error: 'Invitation not found.' });
    }

    if (parsed.data.action === 'accept') {
      project.collaborators[idx].status = 'accepted';
      project.collaborators[idx].userId = authUser.userId;
      if (authUser.name) {
        project.collaborators[idx].name = authUser.name;
      }
      await project.save();
      return reply.send({ ok: true, project: serializeProject(project) });
    }

    if (
      project.collaborators[idx].role === 'owner' ||
      project.ownerId === authUser.userId
    ) {
      return reply.status(400).send({ error: 'Project owner cannot decline ownership.' });
    }

    project.collaborators.splice(idx, 1);
    await project.save();
    return reply.send({ ok: true });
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
    if (
      project.ownerId !== authUser.userId &&
      project.ownerEmail !== authUser.email.toLowerCase()
    ) {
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
    if (
      target.userId === project.ownerId ||
      target.email.toLowerCase() === project.ownerEmail
    ) {
      return reply.status(400).send({ error: 'Cannot change the project owner role.' });
    }
    if (parsed.data.role === 'owner') {
      return reply.status(400).send({ error: 'Collaborators can only be assigned Editor or Viewer.' });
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
    if (
      project.ownerId !== authUser.userId &&
      project.ownerEmail !== authUser.email.toLowerCase()
    ) {
      return reply.status(403).send({ error: 'Only the project owner can revoke access.' });
    }
    const decoded = decodeURIComponent(target).toLowerCase();
    project.collaborators = project.collaborators.filter(
      (c) =>
        c.userId === project.ownerId ||
        c.email.toLowerCase() === project.ownerEmail ||
        (c.userId !== target && c.email.toLowerCase() !== decoded),
    );
    await project.save();
    return reply.send({ project: serializeProject(project) });
  });

  app.get('/api/projects/:slugOrId/files', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.send({ files: [], fileContents: {} });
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
      const pending = findPendingCollaborator(
        project,
        authUser.userId,
        authUser.email,
      );
      if (pending) {
        const owner = project.collaborators.find(
          (c) => c.role === 'owner' || c.userId === project.ownerId,
        );
        return reply.status(403).send({
          error: 'Please accept your project invitation first.',
          pendingInvite: {
            projectId: project._id.toString(),
            projectSlug: project.slug,
            projectName: project.name,
            ownerName: owner?.name || project.ownerEmail,
            ownerEmail: project.ownerEmail,
            role: pending.role,
            invitedAt: (project.updatedAt ?? new Date()).toISOString(),
          },
        });
      }
      return reply.status(403).send({ error: 'Access denied.' });
    }

    let docs = await ProjectFileModel.find({ projectSlug: project.slug })
      .sort({ createdAt: 1 })
      .lean();
    if (docs.length === 0) {
      await backfillProjectFilesFromYjs(project.slug);
      docs = await ProjectFileModel.find({ projectSlug: project.slug })
        .sort({ createdAt: 1 })
        .lean();
    }

    const files: FileNode[] = [];
    const fileContents: Record<string, string> = {};
    for (const d of docs) {
      const visibility = d.visibility === 'private' ? 'private' : 'shared';
      if (visibility === 'private' && d.ownerId && d.ownerId !== authUser.userId) {
        continue;
      }
      files.push({
        id: d.nodeId,
        name: d.name,
        type: d.type,
        parentId: d.parentId ?? null,
        language: d.language,
        updatedAt: (d.updatedAt ?? new Date()).toISOString(),
        ownerId: d.ownerId,
        ownerName: d.ownerName,
        removedUserIds: d.removedUserIds ?? [],
        visibility,
      });
      if (d.type === 'file' && !d.removedUserIds?.includes(authUser.userId)) {
        fileContents[d.nodeId] = d.content ?? '';
      }
    }

    return reply.send({ files, fileContents });
  });

  app.put('/api/projects/:slugOrId/files', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = upsertFileSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid file payload.',
      });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    const userRole = getUserProjectRole(project, authUser.userId, authUser.email);
    if (!userRole || userRole === 'viewer') {
      return reply.status(403).send({ error: 'You do not have edit access to this project.' });
    }

    const { node, content } = parsed.data;
    const existingNode = await ProjectFileModel.findOne({
      projectSlug: project.slug,
      nodeId: node.id,
    }).lean();
    if (
      existingNode &&
      existingNode.ownerId &&
      existingNode.ownerId !== authUser.userId &&
      userRole !== 'owner'
    ) {
      return reply.status(403).send({
        error: 'Only the project owner or file creator can modify file metadata or permissions.',
      });
    }

    const setFields: Record<string, unknown> = {
      projectSlug: project.slug,
      nodeId: node.id,
      name: node.name,
      type: node.type,
      parentId: node.parentId ?? null,
      language: node.language,
      ownerId: node.ownerId ?? authUser.userId,
      ownerName: node.ownerName ?? authUser.name,
      removedUserIds: node.removedUserIds ?? [],
      visibility: node.visibility ?? 'shared',
    };
    if (content !== undefined) {
      setFields.content = content;
    }

    const saved = await ProjectFileModel.findOneAndUpdate(
      { projectSlug: project.slug, nodeId: node.id },
      {
        $set: setFields,
        ...(content === undefined ? { $setOnInsert: { content: '' } } : {}),
      },
      { upsert: true, new: true },
    );

    project.updatedAt = new Date();
    await project.save();

    return reply.send({
      file: {
        id: saved.nodeId,
        name: saved.name,
        type: saved.type,
        parentId: saved.parentId ?? null,
        language: saved.language,
        updatedAt: saved.updatedAt.toISOString(),
        ownerId: saved.ownerId,
        ownerName: saved.ownerName,
        removedUserIds: saved.removedUserIds ?? [],
        visibility: saved.visibility === 'private' ? 'private' : 'shared',
      },
    });
  });

  app.put('/api/projects/:slugOrId/files/batch', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = batchFilesSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid batch file payload.' });
    }
    const { slugOrId } = req.params as { slugOrId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    const userRole = getUserProjectRole(project, authUser.userId, authUser.email);
    if (!userRole || userRole === 'viewer') {
      return reply.status(403).send({ error: 'You do not have edit access to this project.' });
    }

    const { files, fileContents = {} } = parsed.data;
    for (const node of files) {
      const content = fileContents[node.id];
      const setFields: Record<string, unknown> = {
        projectSlug: project.slug,
        nodeId: node.id,
        name: node.name,
        type: node.type,
        parentId: node.parentId ?? null,
        language: node.language,
        ownerId: node.ownerId ?? authUser.userId,
        ownerName: node.ownerName ?? authUser.name,
        removedUserIds: node.removedUserIds ?? [],
        visibility: node.visibility ?? 'shared',
      };
      if (content !== undefined) {
        setFields.content = content;
      }
      await ProjectFileModel.findOneAndUpdate(
        { projectSlug: project.slug, nodeId: node.id },
        {
          $set: setFields,
          ...(content === undefined ? { $setOnInsert: { content: '' } } : {}),
        },
        { upsert: true },
      );
    }

    return reply.send({ ok: true, count: files.length });
  });

  app.patch('/api/projects/:slugOrId/files/:nodeId/content', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const parsed = updateFileContentSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid file content payload.' });
    }
    const { slugOrId, nodeId } = req.params as { slugOrId: string; nodeId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    const userRole = getUserProjectRole(project, authUser.userId, authUser.email);
    if (!userRole || userRole === 'viewer') {
      return reply.status(403).send({ error: 'You do not have edit access to this project.' });
    }

    const updated = await ProjectFileModel.findOneAndUpdate(
      { projectSlug: project.slug, nodeId },
      { $set: { content: parsed.data.content } },
      { new: true },
    );
    if (!updated) {
      return reply.status(404).send({ error: 'File not found.' });
    }

    project.updatedAt = new Date();
    await project.save();

    return reply.send({ ok: true, updatedAt: updated.updatedAt.toISOString() });
  });

  app.delete('/api/projects/:slugOrId/files/:nodeId', async (req, reply) => {
    if (!isDatabaseConnected()) {
      return reply.status(503).send({ error: 'Database is not connected yet.' });
    }
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const { slugOrId, nodeId } = req.params as { slugOrId: string; nodeId: string };
    const project = await findProjectBySlugOrId(slugOrId);
    if (!project) {
      return reply.status(404).send({ error: 'Project not found.' });
    }
    const userRole = getUserProjectRole(project, authUser.userId, authUser.email);
    if (!userRole || userRole === 'viewer') {
      return reply.status(403).send({ error: 'You do not have edit access to this project.' });
    }

    const allNodes = await ProjectFileModel.find({ projectSlug: project.slug })
      .select('nodeId parentId ownerId')
      .lean();
    const targetNode = allNodes.find((n) => n.nodeId === nodeId);
    if (
      targetNode &&
      targetNode.ownerId &&
      targetNode.ownerId !== authUser.userId &&
      userRole !== 'owner'
    ) {
      return reply.status(403).send({
        error: 'Only the project owner or file creator can delete this item.',
      });
    }
    const toRemove = new Set<string>([nodeId]);
    let added = true;
    while (added) {
      added = false;
      for (const item of allNodes) {
        if (item.parentId && toRemove.has(item.parentId) && !toRemove.has(item.nodeId)) {
          toRemove.add(item.nodeId);
          added = true;
        }
      }
    }

    await ProjectFileModel.deleteMany({
      projectSlug: project.slug,
      nodeId: { $in: Array.from(toRemove) },
    });

    project.updatedAt = new Date();
    await project.save();

    return reply.send({ ok: true, deletedIds: Array.from(toRemove) });
  });
}
