const mongoose = require('mongoose');

const ConversationSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: ['PRIVATE', 'GROUP'],
        default: 'PRIVATE'
    },
    members: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    group_name: {
        type: String,
        default: ''
    },
    last_message: {
        content: String,
        sender_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        msg_type: String,
        created_at: Date
    }
}, { timestamps: true });

// Index for fetching user's conversations
ConversationSchema.index({ members: 1 });

module.exports = mongoose.model('Conversation', ConversationSchema);
