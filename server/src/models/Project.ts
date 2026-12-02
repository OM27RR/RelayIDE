import mongoose, { Schema, type Document } from 'mongoose';
import type { CollaboratorInviteStatus, CollaboratorRole } from '@devsync/shared';

export interface ProjectCollaboratorSubdoc {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: CollaboratorRole;
  status?: CollaboratorInviteStatus;
}

export interface ProjectDocument extends Document {
  slug: string;
  name: string;
  ownerId: string;
  ownerEmail: string;
  collaborators: ProjectCollaboratorSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const CollaboratorSchema = new Schema<ProjectCollaboratorSubdoc>(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    avatarColor: { type: String, default: '#6366F1' },
    role: {
      type: String,
      enum: ['owner', 'editor', 'viewer'],
      default: 'editor',
    },
    status: {
      type: String,
      enum: ['pending', 'accepted'],
      default: 'accepted',
    },
  },
  { _id: false },
);

const ProjectSchema = new Schema<ProjectDocument>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    ownerId: { type: String, required: true },
    ownerEmail: { type: String, required: true, lowercase: true, trim: true },
    collaborators: { type: [CollaboratorSchema], default: [] },
  },
  { timestamps: true },
);

export const ProjectModel =
  (mongoose.models.Project as mongoose.Model<ProjectDocument> | undefined) ||
  mongoose.model<ProjectDocument>('Project', ProjectSchema);
