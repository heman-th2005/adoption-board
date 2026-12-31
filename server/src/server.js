import { signingKey } from './middleware/requireAuth.js'
import mongoose from 'mongoose';
import app from './app.js';

signingKey()

const port = process.env.PORT || 4000;
const uri = process.env.MONGODB_URI?.trim();

if (!uri) {
  console.error('MONGODB_URI is required.');
  process.exit(1);
}

try {
  await mongoose.connect(uri);
} catch {
  console.error('Could not connect to MongoDB.');
  process.exit(1);
}

app.listen(port, (error) => {
  if (error) throw error;
  console.log(`Adoption Board API listening on port ${port}`);
});
