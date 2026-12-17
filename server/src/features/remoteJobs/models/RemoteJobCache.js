const mongoose = require('mongoose');
const schema = new mongoose.Schema({ key: {type: String, required: true, unique: true}, ids: [{type: mongoose.Schema.Types.ObjectId, ref: 'RemoteJob'}], expiresAt: {type: Date, required: true}, truncated: {type: Boolean, default: false} });
schema.index({expiresAt: 1}, {expireAfterSeconds: 0});
module.exports = mongoose.models.RemoteJobCache || mongoose.model('RemoteJobCache', schema);
