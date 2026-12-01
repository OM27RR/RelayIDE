import mongoose, { Schema, type Document } from 'mongoose';
import type { SupportedLanguage } from '@devsync/shared';

export interface ExecutionDocument extends Document {
  projectId: string;
  userId: string;
  userName: string;
  language: SupportedLanguage;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  createdAt: Date;
  updatedAt: Date;
}

const ExecutionSchema = new Schema<ExecutionDocument>(
  {
    projectId: { type: String, required: true, index: true, trim: true },
    userId: { type: String, required: true, trim: true },
    userName: { type: String, required: true, trim: true },
    language: {
      type: String,
      required: true,
      enum: [
        'javascript',
        'typescript',
        'python',
        'c',
        'cpp',
        'java',
        'go',
        'rust',
      ],
    },
    command: { type: String, required: true },
    stdout: { type: String, default: '' },
    stderr: { type: String, default: '' },
    exitCode: { type: Number, required: true },
    durationMs: { type: Number, required: true },
  },
  { timestamps: true },
);

ExecutionSchema.index({ projectId: 1, createdAt: -1 });

export const ExecutionModel =
  (mongoose.models.Execution as mongoose.Model<ExecutionDocument> | undefined) ||
  mongoose.model<ExecutionDocument>('Execution', ExecutionSchema);
