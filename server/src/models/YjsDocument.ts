import mongoose, { Schema, type Document } from 'mongoose';

export interface YjsDocRecord extends Document {
  docName: string;
  state: Buffer;
  updatedAt: Date;
}

const YjsDocumentSchema = new Schema<YjsDocRecord>(
  {
    docName: { type: String, required: true, unique: true, index: true },
    state: { type: Buffer, required: true },
  },
  { timestamps: true },
);

export const YjsDocumentModel =
  (mongoose.models.YjsDocument as mongoose.Model<YjsDocRecord> | undefined) ||
  mongoose.model<YjsDocRecord>('YjsDocument', YjsDocumentSchema);
