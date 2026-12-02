import mongoose, { Schema, type Document } from 'mongoose';

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  githubId?: string;
  githubUsername?: string;
  googleId?: string;
  avatarColor: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: false },
    githubId: { type: String, required: false, unique: true, sparse: true },
    githubUsername: { type: String, required: false, trim: true },
    googleId: { type: String, required: false, unique: true, sparse: true },
    avatarColor: { type: String, default: '#6366F1' },
  },
  { timestamps: true },
);

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDocument> | undefined) ||
  mongoose.model<UserDocument>('User', UserSchema);
