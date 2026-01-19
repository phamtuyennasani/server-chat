const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');

router.get('/conversations', chatController.getConversations);
router.post('/conversations/private', chatController.createPrivateConversation);
router.post('/conversations/group', chatController.createGroupConversation);
router.get('/messages', chatController.getMessages);
// router.post('/upload', upload.single('file'), chatController.uploadFile);

module.exports = router;
