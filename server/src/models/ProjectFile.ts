import mongoose, { Schema, type Document } from 'mongoose';
import type { FileNodeType, FileNodeVisibility } from '@devsync/shared';

export interface ProjectFileDocument extends Document {
  projectSlug: string;
  nodeId: string;
  name: string;
  type: FileNodeType;
  parentId: string | null;
  language?: string;
  content: string;
  ownerId?: string;
  ownerName?: string;
  removedUserIds: string[];
  visibility?: FileNodeVisibility;
  createdAt: Date;
  updatedAt: Date;
}

const ProjectFileSchema = new Schema<ProjectFileDocument>(
  {
    projectSlug: { type: String, required: true, trim: true, index: true },
    nodeId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['file', 'folder'], required: true },
    parentId: { type: String, default: null },
    language: { type: String, required: false },
    content: { type: String, default: '' },
    ownerId: { type: String, required: false },
    ownerName: { type: String, required: false },
    removedUserIds: { type: [String], default: [] },
    visibility: {
      type: String,
      enum: ['shared', 'private'],
      default: 'shared',
    },
  },
  { timestamps: true },
);

ProjectFileSchema.index({ projectSlug: 1, nodeId: 1 }, { unique: true });

export const ProjectFileModel =
  (mongoose.models.ProjectFile as mongoose.Model<ProjectFileDocument> | undefined) ||
  mongoose.model<ProjectFileDocument>('ProjectFile', ProjectFileSchema);
