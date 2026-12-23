import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

const mongoServer = await MongoMemoryServer.create();
const uri = mongoServer.getUri();
process.env.MONGODB_URI = uri;
await mongoose.connect(uri);

process.on('exit', () => {
  mongoServer.stop().catch(() => {});
});
