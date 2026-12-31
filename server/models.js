const mongoose = require('mongoose');
const { Schema } = mongoose;

const User = mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  suspended: { type: Boolean, default: false },
  avatar: { type: String, default: '' },
  org: { type: String, default: '', maxlength: 100 },
  phone: { type: String, default: '', maxlength: 20 },
}, { timestamps: true }));

const Meeting = mongoose.model('Meeting', new Schema({
  meetingId: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  host: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  hasPassword: { type: Boolean, default: false },
  passwordHash: { type: String, default: '' },
  status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled' },
  scheduledFor: Date,
  startedAt: Date,
  endedAt: Date,
  code: Buffer,
  requireCamera: { type: Boolean, default: false },
  removed: [String], // users who need host approval to return
  participants: [{
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    name: String,
    joinedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true }));

const Message = mongoose.model('Message', new Schema({
  meetingId: { type: String, required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: String,
  text: { type: String, required: true, maxlength: 2000 },
}, { timestamps: true }));

module.exports = { User, Meeting, Message };
