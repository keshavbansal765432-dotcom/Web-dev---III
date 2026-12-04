const mongoose = require('mongoose');

async function connectDB(uri) {
  if (!uri) throw new Error('MONGO_URI is not defined in environment');
  await mongoose.connect(uri);
  console.log('[db] MongoDB connected');
}

module.exports = connectDB;
