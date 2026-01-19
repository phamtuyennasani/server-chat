const mongoose = require('mongoose');

const PermissionSchema = new mongoose.Schema({
    department_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Department',
        required: true,
        unique: true // Mỗi phòng chỉ có 1 record phân quyền
    },
    allowed_chat_with: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Department'
    }]
}, { timestamps: true });

module.exports = mongoose.model('Permission', PermissionSchema);
