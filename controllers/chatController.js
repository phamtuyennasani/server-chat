const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Permission = require('../models/Permission');
const User = require('../models/User');

// --- Helper: Check Permission ---
const checkChatPermission = async (senderId, receiverId) => {
    const sender = await User.findById(senderId);
    const receiver = await User.findById(receiverId);

    if (!sender || !receiver) return false;

    // If same department, always allow? (Assume yes for now, or configurable)
    // if (sender.department_id.equals(receiver.department_id)) return true; 

    const permission = await Permission.findOne({ department_id: sender.department_id });
    if (!permission) return false;

    // Check if receiver's dept is in allowed list
    const isAllowed = permission.allowed_chat_with.some(id => id.equals(receiver.department_id));
    return isAllowed;
};

// --- API Methods ---

// 1. Get My Conversations
// 1. Get My Conversations
exports.getConversations = async (req, res) => {
    const userId = req.query.userId;
    try {
        const conversations = await Conversation.find({ members: userId })
            .populate('members', 'full_name avatar_url status')
            .sort({ updatedAt: -1 });

        // Enrich with read status
        const enrichedConversations = await Promise.all(conversations.map(async (conv) => {
            const convObj = conv.toObject();

            // Get the actual last message document to check read_by
            const lastMsg = await Message.findOne({ conversation_id: conv._id }).sort({ createdAt: -1 });

            if (lastMsg) {
                // Check if current user has read this message
                const isRead = lastMsg.read_by.some(r => r.user_id.toString() === userId);
                convObj.isRead = isRead;

                // Ensure last_message in convo matches the real one (in case of sync issues, but mainly for read status context if needed)
                // Actually we just need isRead for the UI logic requested.
                // Also passing the full real last message might be safer but conv.last_message is usually enough for content.
            } else {
                convObj.isRead = true; // No messages implies nothing to read
            }

            return convObj;
        }));

        res.json(enrichedConversations);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// 2. Create Private Conversation
exports.createPrivateConversation = async (req, res) => {
    const { senderId, receiverId } = req.body;

    try {
        // Validation: Permission
        const allowed = await checkChatPermission(senderId, receiverId);
        if (!allowed) {
            return res.status(403).json({ message: 'Bạn không có quyền chat với nhân viên phòng ban này.' });
        }

        // Check if exists
        const existing = await Conversation.findOne({
            type: 'PRIVATE',
            members: { $all: [senderId, receiverId] }
        });

        if (existing) return res.json(existing);

        // Create new
        const newConvo = new Conversation({
            type: 'PRIVATE',
            members: [senderId, receiverId],
            updated_at: new Date()
        });
        await newConvo.save();

        // Populate for frontend
        await newConvo.populate('members', 'full_name avatar_url status');
        res.status(201).json(newConvo);

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// 3. Create Group Conversation (Skip permission check for simplicity or Logic: Creator must have permission with ALL)
exports.createGroupConversation = async (req, res) => {
    const { senderId, memberIds, groupName } = req.body;
    // memberIds should include senderId
    const members = [...new Set([...memberIds, senderId])];

    try {
        const newConvo = new Conversation({
            type: 'GROUP',
            members: members,
            group_name: groupName,
            updated_at: new Date()
        });
        await newConvo.save();
        res.status(201).json(newConvo);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// 4. Get Messages (Pagination)
exports.getMessages = async (req, res) => {
    const { conversationId, page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;

    try {
        const messages = await Message.find({ conversation_id: conversationId })
            .sort({ createdAt: -1 }) // Get latest first
            .skip(skip)
            .limit(parseInt(limit))
            .populate('sender_id', 'full_name avatar_url');

        // Return reversed to show chronological in UI (Oldest -> Newest) if client wants, or handle in client.
        // Usually client prepends.
        res.json(messages);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// 5. Send Message (HTTP fallback or for File Uploads)
// Ideally handle via Socket, but file upload needs API
exports.uploadFile = async (req, res) => {
    // Implement file upload logic here (Multer)
    // Return URL
    res.json({ url: 'https://placeholder.com/image.png' });
};
