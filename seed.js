const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Department = require('./models/Department');
const User = require('./models/User');
const Permission = require('./models/Permission');

dotenv.config();

mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ Connected to MongoDB Atlas'))
    .catch((err) => {
        console.error('❌ MongoDB Connection Error:', err);
        process.exit(1);
    });

const seedData = async () => {
    try {
        // Clear old data
        await Department.deleteMany({});
        await User.deleteMany({});
        await Permission.deleteMany({});

        console.log('🧹 Old data cleared.');

        // 1. Create Departments
        const departments = await Department.create([
            { name: 'Phòng Sale', code: 'SALE', description: 'Bộ phận kinh doanh' },
            { name: 'Phòng Kế Toán', code: 'KT', description: 'Bộ phận tài chính kế toán' },
            { name: 'Phòng Nhân Sự', code: 'HR', description: 'Bộ phận nhân sự' },
            { name: 'Ban Giám Đốc', code: 'BGD', description: 'Lãnh đạo công ty' }
        ]);

        const [sale, kt, hr, bgd] = departments;
        console.log('🏢 Departments created:', departments.length);

        // 2. Create Users
        const users = await User.create([
            { username: 'admin', password: '123', full_name: 'Administrator', department_id: bgd._id, role: 'ADMIN' },
            { username: 'sale1', password: '123', full_name: 'Nguyễn Văn Sale', department_id: sale._id, role: 'USER' },
            { username: 'sale2', password: '123', full_name: 'Trần Thị Sale', department_id: sale._id, role: 'USER' },
            { username: 'kt1', password: '123', full_name: 'Lê Văn Kế Toán', department_id: kt._id, role: 'USER' },
            { username: 'hr1', password: '123', full_name: 'Phạm Thị Nhân Sự', department_id: hr._id, role: 'USER' }
        ]);
        console.log('👥 Users created:', users.length);

        // 3. Create Permissions (Rules)
        // Rule: 
        // - Sale được chat với Kế toán (để chốt đơn)
        // - Kế toán được chat với Sale
        // - Nhân sự được chat với tất cả
        // - Giám đốc được chat với tất cả

        await Permission.create([
            {
                department_id: sale._id,
                allowed_chat_with: [kt._id, hr._id, bgd._id] // Sale chat đc vs KT, HR, BGD
            },
            {
                department_id: kt._id,
                allowed_chat_with: [sale._id, hr._id, bgd._id]
            },
            {
                department_id: hr._id,
                allowed_chat_with: [sale._id, kt._id, bgd._id] // HR chat all
            },
            {
                department_id: bgd._id,
                allowed_chat_with: [sale._id, kt._id, hr._id] // GD chat all
            }
        ]);
        console.log('🔒 Permissions set.');

        console.log('✅ Seeding completed!');
        process.exit(0);

    } catch (error) {
        console.error('❌ Seeding failed:', error);
        process.exit(1);
    }
};

seedData();
