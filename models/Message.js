const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
    conversation_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation',
        required: true
    },
    sender_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    content: {
        type: String,
        required: true
    },
    msg_type: {
        type: String,
        enum: ['TEXT', 'IMAGE', 'FILE', 'ICON'],
        default: 'TEXT'
    },
    read_by: [{
        user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        read_at: { type: Date, default: Date.now }
    }]
}, { timestamps: true });

// Index for pagination (load messages by conversation desc)
MessageSchema.index({ conversation_id: 1, createdAt: -1 });

module.exports = mongoose.model('Message', MessageSchema);
