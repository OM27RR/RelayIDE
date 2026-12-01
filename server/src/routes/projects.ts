import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isDatabaseConnected } from '../db/connect.js';
import { ProjectModel } from '../models/Project.js';
import { getRequestUser } from '../utils/auth.js';

const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(80),
});

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `project-${Date.now()}`;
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
      project: {
        id: project._id.toString(),
        slug: project.slug,
        name: project.name,
        ownerId: project.ownerId,
        ownerEmail: project.ownerEmail,
        collaboratorsCount: project.collaborators.length,
        updatedAt: project.updatedAt,
      },
    });
  });
}
