const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const { Server } = require("socket.io");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*", // Cần update lại khi deploy production
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/departments', require('./routes/departments'));
app.use('/api/users', require('./routes/users'));
app.use('/api/permissions', require('./routes/permissions'));
app.use('/api/chat', require('./routes/chat'));

// Upload Logic
const multer = require('multer');
const path = require('path');

// Configure Multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/')
    },
    filename: function (req, file, cb) {
        // Create unique name but keep extension
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

// Serve Static Files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Upload Route
app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }
    const fullUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    res.json({ url: fullUrl });
});

// Database Connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ Connected to MongoDB Atlas'))
    .catch((err) => console.error('❌ MongoDB Connection Error:', err));

// Basic Route
app.get('/', (req, res) => {
    res.send('Internal Chat API is running...');
});

// License Validation Endpoint
const License = require('./models/License');

app.post('/api/validate-license', async (req, res) => {
    const { licenseKey, domain } = req.body;

    // Normalize domain (remove protocol, www, port if needed, but simple hostname check is best for now)
    // req.body.domain comes from window.location.hostname

    try {
        const license = await License.findOne({ key: licenseKey });

        if (!license) {
            return res.status(403).json({ valid: false, message: 'License key not found' });
        }

        if (!license.is_active) {
            return res.status(403).json({ valid: false, message: 'License is inactive' });
        }

        // Strict Domain Check
        // Allow if license.domain is '*' or exactly matches the request domain
        if (license.domain !== '*' && license.domain !== domain) {
            return res.status(403).json({
                valid: false,
                message: `License is invalid for this domain (${domain}). Registered for: ${license.domain}`
            });
        }

        return res.json({ valid: true });

    } catch (err) {
        console.error(err);
        return res.status(500).json({ valid: false, message: 'Server error' });
    }
});

// Auto-seed Default License for Localhost (Development)
const seedLicense = async () => {
    try {
        const exists = await License.findOne({ key: 'INTERNAL_CHAT_2024' });
        if (!exists) {
            await License.create({
                key: 'INTERNAL_CHAT_2024',
                domain: 'localhost', // Only allows localhost
                client_name: 'Internal Dev',
                is_active: true
            });
            console.log('🔑 Seeded default license for localhost');
        }
    } catch (e) {
        console.error('License Seed Error:', e);
    }
};
// Run seed on connect
mongoose.connection.once('open', seedLicense);

// Socket.io Connection
const Message = require('./models/Message');
const Conversation = require('./models/Conversation');

// Online Users Tracker
const onlineUsers = new Map(); // userId -> Set<socketId>

app.get('/api/stats/online', (req, res) => {
    res.json({ count: onlineUsers.size });
});

io.on('connection', (socket) => {
    const userId = socket.handshake.query.userId;
    console.log(`User connected: ${socket.id} (ID: ${userId || 'Anonymous'})`);

    if (userId) {
        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
            // Broadcast only when user first comes online (first socket)
            io.emit('user_connected', userId);
        }
        onlineUsers.get(userId).add(socket.id);

        io.emit('online_count', onlineUsers.size);
    }

    // Client requests list of online users
    socket.on('get_active_users', () => {
        socket.emit('active_users', Array.from(onlineUsers.keys()));
    });

    // Join a specific conversation room
    socket.on('join_conversation', (conversationId) => {
        socket.join(conversationId);
        console.log(`User ${socket.id} joined room ${conversationId}`);
    });

    // Typing Indicator
    socket.on('typing', ({ conversation_id, user }) => { // user: { _id, full_name }
        socket.to(conversation_id).emit('typing', { conversation_id, user });
    });

    socket.on('stop_typing', ({ conversation_id, user_id }) => {
        socket.to(conversation_id).emit('stop_typing', { conversation_id, user_id });
    });

    // Mark Messages as Read
    socket.on('mark_read', async ({ conversation_id, user_id, message_ids }) => {
        // message_ids: array of message _ids to mark as read by user_id
        try {
            if (message_ids && message_ids.length > 0) {
                await Message.updateMany(
                    { _id: { $in: message_ids } },
                    { $addToSet: { read_by: { user_id: user_id, read_at: new Date() } } }
                );
                // Notify others in room that messages were read
                io.to(conversation_id).emit('messages_read', { conversation_id, user_id, message_ids });
            }
        } catch (e) { console.error(e); }
    });

    // Send Message
    socket.on('send_message', async (payload) => {
        // payload: { conversation_id, sender_id, content, msg_type }
        try {
            const { conversation_id, sender_id, content, msg_type } = payload;

            // 1. Save to DB
            const newMessage = new Message({
                conversation_id,
                sender_id,
                content,
                msg_type: msg_type || 'TEXT',
                created_at: new Date()
            });
            await newMessage.save();

            // 2. Update Conversation (Last Message)
            await Conversation.findByIdAndUpdate(conversation_id, {
                last_message: {
                    content: msg_type === 'IMAGE' ? '[Hình ảnh]' : content,
                    sender_id,
                    msg_type,
                    created_at: new Date()
                },
                updated_at: new Date()
            });

            // 3. Populate sender info for client
            await newMessage.populate('sender_id', 'full_name avatar_url');

            // 4. Emit to Room (for those active in chat)
            io.to(conversation_id).emit('new_message', newMessage);

            // 5. ALSO Emit to specific sockets of members (for Notifications/List updates in background)
            // Get members of this conversation
            const conversation = await Conversation.findById(conversation_id);
            if (conversation) {
                conversation.members.forEach(memberId => {
                    const memberIdStr = memberId.toString();
                    if (onlineUsers.has(memberIdStr)) {
                        const memberSockets = onlineUsers.get(memberIdStr);
                        memberSockets.forEach(socketId => {
                            // Avoid double sending if socket is already in room (optional, but 'new_message' handler needs to be idempotent or we rely on client filtering)
                            // Ideally client handles duplicates, OR we check if socket is in room. 
                            // Easier approach: Emit a SEPARATE event for list update? 
                            // OR: Just emit 'new_message' to them directly.
                            // However, io.to(room) already sends to everyone in room.
                            // We need to send to members who are NOT in the room.

                            // Check if this socket is in the room? Hard to check cheaply in adapter.
                            // Simply emit a 'notification' event or ensure client handles 'new_message' gracefully.
                            // Let's modify client to handle 'new_message' even if not joined.
                            // Server side: Send to all members individually (except sender maybe).

                            // BETTER APPROACH:
                            // The client ONLY joins the room when "Open Conversation".
                            // So if they are in "List View" or "Closed Widget", they are NOT in the room.
                            // thus, io.to(conversation_id) does NOTHING for them.

                            // SO: We MUST iterate online members and emit to them.
                            io.to(socketId).emit('new_message', newMessage);
                        });
                    }
                });
            }

        } catch (error) {
            console.error('Socket Error:', error);
            socket.emit('error', 'Message delivery failed');
        }
    });

    socket.on('disconnect', () => {
        if (userId && onlineUsers.has(userId)) {
            const userSockets = onlineUsers.get(userId);
            userSockets.delete(socket.id);
            if (userSockets.size === 0) {
                onlineUsers.delete(userId);
                io.emit('user_disconnected', userId);
                io.emit('online_count', onlineUsers.size);
            }
        }
        console.log(`User disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
