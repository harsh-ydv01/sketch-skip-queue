/**
 * ============================================================================
 * QuickBite Campus — Full-Stack Web Programming Evaluation Server (server.js)
 * ============================================================================
 * Covers all 4 Evaluation Modules:
 *   1. Fetching & showing data via External APIs (/api/external/meals, /api/external/weather)
 *   2. Node.js & Express Setup (Middleware, CORS, Static File Serving, Page Routes, Error Handling)
 *   3. Express APIs to Save/Fetch Data to Local JSON Files (data/users.json, data/menu.json, data/orders.json)
 *   4. Full CRUD Operations (CREATE, READ, UPDATE, DELETE) using Express APIs & MongoDB (Mongoose)
 * ============================================================================
 */

const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

// Optional dotenv support if installed
try {
    require('dotenv').config();
} catch (_) {}

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/quickbite_campus';

// ============================================================================
// 2. NODE & EXPRESS SETUP — Middleware & Static Serving
// ============================================================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Built-in CORS middleware (works even without external 'cors' package)
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// Request logger middleware for evaluation visibility
app.use((req, res, next) => {
    const timestamp = new Date().toLocaleTimeString('en-IN');
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
    next();
});

// Serve static frontend files (HTML, CSS, JS, images, data) from current directory
app.use(express.static(__dirname));

// Handle case-sensitivity between menu.js and Menu.js
app.get('/menu.js', (req, res) => {
    const lowerPath = path.join(__dirname, 'menu.js');
    const upperPath = path.join(__dirname, 'Menu.js');
    if (fs.existsSync(lowerPath)) return res.sendFile(lowerPath);
    if (fs.existsSync(upperPath)) return res.sendFile(upperPath);
    res.status(404).send('// menu.js not found');
});

// Handle legacy checkout link in mycart.js ("checkout web.html")
app.get('/checkout%20web.html', (req, res) => {
    res.redirect('/PaymentPortal.html');
});

// ============================================================================
// 3. LOCAL JSON FILE STORAGE SETUP & HELPERS
// ============================================================================
const DATA_DIR = path.join(__dirname, 'data');
const USERS_JSON_PATH = path.join(DATA_DIR, 'users.json');
const MENU_JSON_PATH = path.join(DATA_DIR, 'menu.json');
const ORDERS_JSON_PATH = path.join(DATA_DIR, 'orders.json');

const INITIAL_MENU = [
    { id: 'aloo-paratha', name: 'Crispy Aloo Paratha with Curd', category: 'breakfast', diet: 'veg', tag: 'bestseller', price: 55, prep: 8, desc: 'Whole wheat flatbread stuffed with spiced potato mash, served with chilled curd, pickle and white butter.', image: 'images/aloo-paratha.jpg', available: true },
    { id: 'idli-sambar', name: 'South Indian Idli Sambar (2 pcs)', category: 'breakfast', diet: 'veg', tag: 'healthy', price: 45, prep: 5, desc: 'Steamed fermented rice & lentil cakes accompanied by piping hot sambar and coconut chutney.', image: 'images/idli-sambar.jpg', available: true },
    { id: 'masala-dosa', name: 'Classic Masala Dosa', category: 'breakfast', diet: 'veg', tag: '', price: 70, prep: 9, desc: 'Crisp crepe folded around spicy tempered onion-potato masala, served with sambar and chutneys.', image: 'images/masala-dosa.jpg', available: true },
    { id: 'poha', name: 'Poha with Sev & Peanuts', category: 'breakfast', diet: 'veg', tag: 'fav', price: 35, prep: 4, desc: 'Light turmeric flattened rice tossed with onions, crunchy mustard seeds, peanuts and fresh sev.', image: 'images/poha.jpg', available: true },
    { id: 'egg-bhurji-pav', name: 'Egg Bhurji with 2 Pav', category: 'breakfast', diet: 'nonveg', tag: '', price: 60, prep: 6, desc: 'Double egg masala scramble sauteed with fresh cilantro, green chilies and onions, with 2 buttered pav.', image: 'images/egg-bhurji-pav.jpg', available: true },
    { id: 'veg-momos', name: 'Steamed Veg Momos (6 pcs)', category: 'momos', diet: 'veg', tag: 'bestseller', price: 65, prep: 8, desc: 'Finely minced cabbage, carrots, spring onions and cottage cheese filling, steamed fresh with a fiery garlic dip.', image: 'images/veg-momos.jpg', available: true },
    { id: 'chicken-momos', name: 'Steamed Chicken Momos (6 pcs)', category: 'momos', diet: 'nonveg', tag: 'fav', price: 85, prep: 7, desc: 'Juicy spiced minced chicken filling steamed fresh, served with zesty red chilli dip.', image: 'images/chicken-momos.jpg', available: true },
    { id: 'tandoori-momos', name: 'Tandoori Kurkure Momos', category: 'momos', diet: 'veg', tag: 'chef-special', price: 95, prep: 10, desc: 'Cornflake crumb-coated crunchy dumplings drenched in rich smoky tandoori masala.', image: 'images/tandoori-momos.jpg', available: true },
    { id: 'paneer-thali', name: 'Paneer Butter Masala Thali', category: 'curries', diet: 'veg', tag: 'bestseller', price: 130, prep: 10, desc: 'Rich cottage cheese gravy, yellow dal, 3 whole-wheat rotis, fragrant jeera rice and fresh salad.', image: 'images/paneer-thali.jpg', available: true },
    { id: 'mutton-curry-combo', name: 'Mutton Curry Rice Combo', category: 'curries', diet: 'nonveg', tag: 'chef-special', price: 175, prep: 12, desc: 'Slow-cooked homestyle tender goat curry served with steamed basmati rice and onion salad.', image: 'images/mutton-curry-combo.jpg', available: true },
    { id: 'chole-bhature', name: 'Chole Bhature (2 pcs)', category: 'curries', diet: 'veg', tag: 'fav', price: 85, prep: 6, desc: 'Deep-fried puffed leavened breads accompanied by spicy slow-cooked chickpea curry.', image: 'images/chole-bhature.jpg', available: true },
    { id: 'chicken-biryani', name: 'Campus Chicken Biryani Bowl', category: 'curries', diet: 'nonveg', tag: 'bestseller', price: 140, prep: 6, desc: 'Fragrant basmati cooked on dum with succulent marinated chicken pieces, served with raita.', image: 'images/chicken-biryani.jpg', available: true },
    { id: 'paneer-tikka-roll', name: 'Paneer Tikka Roll', category: 'rolls', diet: 'veg', tag: 'fav', price: 80, prep: 5, desc: 'Marinated grilled paneer cubes, crunchy bell peppers, sliced onions and tangy chutney in a paratha wrap.', image: 'images/paneer-tikka-roll.jpg', available: true },
    { id: 'cold-coffee', name: 'Thick Cold Coffee w/ Chocolate', category: 'drinks', diet: 'veg', tag: 'bestseller', price: 50, prep: 3, desc: 'Blended espresso roast with rich creamy dairy, chocolate ganache and a scoop of ice cream.', image: 'images/cold-coffee.jpg', available: true },
    { id: 'masala-chai', name: 'Kullad Masala Ginger Chai', category: 'drinks', diet: 'veg', tag: 'fav', price: 20, prep: 0, desc: 'Authentic Assam tea brewed with freshly crushed ginger, green cardamom and warm spices.', image: 'images/masala-chai.jpg', available: true }
];

const INITIAL_ORDERS = [
    {
        orderId: 'QB-84920',
        token: 42,
        studentName: 'Anant Yadav',
        studentEmail: 'anant.yadav.25cse@bmu.edu.in',
        items: [
            { id: 'veg-momos', name: 'Steamed Veg Momos (6 pcs)', qty: 2, price: 65 },
            { id: 'paneer-tikka-roll', name: 'Paneer Tikka Roll', qty: 1, price: 80 },
            { id: 'idli-sambar', name: 'South Indian Idli Sambar (2 pcs)', qty: 1, price: 45 }
        ],
        subtotal: 255,
        packagingFee: 10,
        subsidy: 15,
        total: 250,
        slot: 'Lunch Slot 1 (12:15 PM – 12:30 PM)',
        counter: 'Counter #02 • Picked Up & Completed',
        paymentMethod: 'Paid via UPI (GPAY-CAMPUS-770)',
        status: 'done',
        month: 'this',
        notes: 'Pack momos separately, extra spicy roll',
        noCutlery: true,
        placedAt: 'Placed Today, 12:04 PM',
        createdAt: new Date().toISOString()
    },
    {
        orderId: 'QB-84311',
        token: 19,
        studentName: 'Anant Yadav',
        studentEmail: 'anant.yadav.25cse@bmu.edu.in',
        items: [
            { id: 'paneer-paratha', name: 'Crispy Golden Paneer Paratha', qty: 2, price: 80 },
            { id: 'masala-chai', name: 'Masala Chai (Kulhad)', qty: 2, price: 20 }
        ],
        subtotal: 200,
        packagingFee: 10,
        subsidy: 10,
        total: 200,
        slot: 'Evening Snack Slot',
        counter: 'Counter #01 (Newcafe Express) • Picked Up',
        paymentMethod: 'Paid via UPI (PAYTM-WALLET)',
        status: 'done',
        month: 'this',
        notes: '',
        noCutlery: true,
        placedAt: 'Yesterday, 4:15 PM',
        createdAt: new Date(Date.now() - 86400000).toISOString()
    }
];

function ensureJsonFiles() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(USERS_JSON_PATH)) {
        fs.writeFileSync(USERS_JSON_PATH, JSON.stringify([], null, 2), 'utf8');
    }
    if (!fs.existsSync(MENU_JSON_PATH)) {
        fs.writeFileSync(MENU_JSON_PATH, JSON.stringify(INITIAL_MENU, null, 2), 'utf8');
    }
    if (!fs.existsSync(ORDERS_JSON_PATH)) {
        fs.writeFileSync(ORDERS_JSON_PATH, JSON.stringify(INITIAL_ORDERS, null, 2), 'utf8');
    }
}
ensureJsonFiles();

async function readJsonFile(filePath, fallback = []) {
    try {
        const raw = await fsp.readFile(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (err) {
        return fallback;
    }
}

async function writeJsonFile(filePath, data) {
    await fsp.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

// Password hashing helper matching auth_local.js format (salt:sha256)
function hashPassword(password, salt) {
    salt = salt || 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const hash = crypto.createHash('sha256').update(salt + ':' + password).digest('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(':')) return false;
    const salt = storedHash.split(':')[0];
    return hashPassword(password, salt) === storedHash;
}

// ============================================================================
// 4. MONGODB CONNECTION & MONGOOSE MODELS (CRUD)
// ============================================================================
let isMongoConnected = false;

mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 10000
})
    .then(async () => {
        isMongoConnected = true;
        const safeUri = MONGO_URI.replace(/:([^:@]+)@/, ':****@');
        console.log(`[MongoDB] Successfully connected to ${safeUri}`);
        await seedMongoDatabase();
    })
    .catch((err) => {
        isMongoConnected = false;
        const safeUri = MONGO_URI.replace(/:([^:@]+)@/, ':****@');
        console.warn(`[MongoDB] Could not connect to ${safeUri} (${err.message}).`);
        console.warn(`[MongoDB] Running with automatic Local JSON fallback so all APIs remain 100% functional.`);
    });

// --- Mongoose Schema 1: Student User ---
const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    rollNo: { type: String, required: true, unique: true, trim: true },
    department: { type: String, required: true },
    passwordHash: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});
const User = mongoose.models.User || mongoose.model('User', userSchema);

// --- Mongoose Schema 2: Canteen Menu Item ---
const menuItemSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, default: 'snacks' },
    diet: { type: String, enum: ['veg', 'nonveg'], default: 'veg' },
    tag: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 },
    prep: { type: Number, default: 5 },
    desc: { type: String, default: '' },
    image: { type: String, default: 'images/veg-momos.jpg' },
    available: { type: Boolean, default: true }
}, { timestamps: true });
const MenuItem = mongoose.models.MenuItem || mongoose.model('MenuItem', menuItemSchema);

// --- Mongoose Schema 3: Student Canteen Order ---
const orderSchema = new mongoose.Schema({
    orderId: { type: String, required: true, unique: true },
    token: { type: Number, default: () => Math.floor(10 + Math.random() * 90) },
    studentName: { type: String, default: 'BMU Student' },
    studentEmail: { type: String, default: 'student@bmu.edu.in' },
    items: [
        {
            id: String,
            name: String,
            qty: { type: Number, default: 1 },
            price: Number
        }
    ],
    subtotal: { type: Number, required: true },
    packagingFee: { type: Number, default: 10 },
    subsidy: { type: Number, default: 15 },
    total: { type: Number, required: true },
    slot: { type: String, default: 'Lunch Slot 1 (12:15 PM – 12:30 PM)' },
    counter: { type: String, default: 'Counter #02 (BMU Sketch Cafe)' },
    paymentMethod: { type: String, default: 'Paid via UPI' },
    status: { type: String, enum: ['preparing', 'ready', 'done', 'cancelled'], default: 'preparing' },
    month: { type: String, default: 'this' },
    notes: { type: String, default: '' },
    noCutlery: { type: Boolean, default: true },
    placedAt: { type: String, default: () => 'Placed Today, ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) }
}, { timestamps: true });
const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);

async function seedMongoDatabase() {
    if (!isMongoConnected) return;
    try {
        const menuCount = await MenuItem.countDocuments();
        if (menuCount === 0) {
            await MenuItem.insertMany(INITIAL_MENU);
            console.log('Seeded initial MenuItems collection in MongoDB');
        }
        const orderCount = await Order.countDocuments();
        if (orderCount === 0) {
            await Order.insertMany(INITIAL_ORDERS);
            console.log('Seeded initial Orders collection in MongoDB');
        }
        const userCount = await User.countDocuments();
        if (userCount === 0) {
            await User.create({
                id: 'u-taksh',
                fullName: 'Taksh Mehlawat',
                email: 'taksh.mehlawat.25cse@bmu.edu.in',
                rollNo: '250412',
                department: 'SOET',
                passwordHash: hashPassword('Campus@123')
            });
            console.log('Seeded initial student User in MongoDB');
        }
    } catch (err) {
        console.error('Error seeding MongoDB:', err.message);
    }
}

// ============================================================================
// 1. EXTERNAL APIs ROUTES (Fetching & Showing Data via External APIs)
// ============================================================================

/**
 * GET /api/external/meals
 * Fetches Indian meal specials from TheMealDB Public API (with fallback if offline)
 */
app.get('/api/external/meals', async (req, res) => {
    const search = req.query.q || 'Indian';
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const apiUrl = `https://www.themealdb.com/api/json/v1/1/filter.php?a=${encodeURIComponent(search)}`;
        const response = await fetch(apiUrl, { signal: controller.signal });
        clearTimeout(timeout);

        if (!response.ok) throw new Error(`External API status ${response.status}`);
        const data = await response.json();
        const meals = (data.meals || []).slice(0, 6).map((m, idx) => ({
            externalId: m.idMeal,
            name: m.strMeal,
            image: m.strMealThumb,
            campusPrice: 65 + (idx * 15),
            calories: 280 + (idx * 45) + ' kcal',
            source: 'TheMealDB External API'
        }));

        res.json({
            success: true,
            source: 'https://www.themealdb.com/api/json/v1/1/filter.php?a=Indian',
            count: meals.length,
            meals
        });
    } catch (err) {
        // Fallback response if campus Wi-Fi blocks external requests
        res.json({
            success: true,
            source: 'TheMealDB External API (Offline Cache Fallback)',
            count: 4,
            meals: [
                { externalId: '52795', name: 'Chicken Handi', image: 'https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg', campusPrice: 145, calories: '520 kcal', source: 'TheMealDB' },
                { externalId: '52785', name: 'Dal Fry Tadka', image: 'https://www.themealdb.com/images/media/meals/wuxrtu1483564410.jpg', campusPrice: 70, calories: '310 kcal', source: 'TheMealDB' },
                { externalId: '52807', name: 'Baingan Bharta', image: 'https://www.themealdb.com/images/media/meals/urtpqw1487341253.jpg', campusPrice: 80, calories: '260 kcal', source: 'TheMealDB' },
                { externalId: '52865', name: 'Matar Paneer', image: 'https://www.themealdb.com/images/media/meals/sywswr1511383814.jpg', campusPrice: 110, calories: '410 kcal', source: 'TheMealDB' }
            ]
        });
    }
});

/**
 * GET /api/external/weather
 * Fetches live BMU Campus Weather (Kapriwas, Haryana) via Open-Meteo External API
 * and recommends canteen beverages/snacks accordingly.
 */
app.get('/api/external/weather', async (req, res) => {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const url = 'https://api.open-meteo.com/v1/forecast?latitude=28.2467&longitude=76.8136&current_weather=true';
        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (!response.ok) throw new Error(`Weather API status ${response.status}`);
        const data = await response.json();
        const temp = data.current_weather ? data.current_weather.temperature : 28;
        const recommendation = temp >= 26
            ? { dish: 'Thick Cold Coffee w/ Chocolate', id: 'cold-coffee', price: 50, reason: `Warm ${temp}°C on BMU campus — cool down with a chiller!` }
            : { dish: 'Kullad Masala Ginger Chai', id: 'masala-chai', price: 20, reason: `Pleasant ${temp}°C breeze at BMU — perfect weather for hot Kullad Chai!` };

        res.json({
            success: true,
            campus: 'BML Munjal University (Kapriwas, Haryana)',
            temperatureC: temp,
            windSpeedKmh: data.current_weather ? data.current_weather.windspeed : 8,
            recommendation,
            source: 'Open-Meteo Public API'
        });
    } catch (err) {
        res.json({
            success: true,
            campus: 'BML Munjal University (Kapriwas, Haryana)',
            temperatureC: 27.5,
            windSpeedKmh: 9.2,
            recommendation: {
                dish: 'Thick Cold Coffee w/ Chocolate',
                id: 'cold-coffee',
                price: 50,
                reason: 'Warm 27.5°C on BMU campus — cool down with our bestseller Cold Coffee!'
            },
            source: 'Open-Meteo API (Offline Fallback)'
        });
    }
});

// ============================================================================
// 3. EXPRESS APIs TO SAVE / FETCH DATA TO LOCAL JSON FILES
// ============================================================================

/**
 * GET /api/json/users — Fetch all users from data/users.json
 */
app.get('/api/json/users', async (req, res) => {
    const users = await readJsonFile(USERS_JSON_PATH, []);
    const safeUsers = users.map(({ passwordHash, ...rest }) => rest);
    res.json({ success: true, storage: 'data/users.json', count: safeUsers.length, users: safeUsers });
});

/**
 * POST /api/json/users — Save/register a new student user to data/users.json
 */
app.post('/api/json/users', async (req, res) => {
    const { fullName, email, rollNo, department, password } = req.body;
    if (!fullName || !email || !rollNo || !department || !password) {
        return res.status(400).json({ success: false, message: 'All fields (fullName, email, rollNo, department, password) are required.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[a-z0-9._-]+@bmu\.edu\.in$/i.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Please use your official @bmu.edu.in email ID.' });
    }

    const users = await readJsonFile(USERS_JSON_PATH, []);
    if (users.some(u => u.email === cleanEmail)) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    if (users.some(u => u.rollNo === String(rollNo).trim())) {
        return res.status(409).json({ success: false, message: 'An account with this roll number already exists.' });
    }

    const newUser = {
        id: crypto.randomUUID ? crypto.randomUUID() : 'u' + Date.now(),
        fullName: String(fullName).trim(),
        email: cleanEmail,
        rollNo: String(rollNo).trim(),
        department: String(department).trim(),
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString()
    };

    users.push(newUser);
    await writeJsonFile(USERS_JSON_PATH, users);

    // Also sync to MongoDB if connected
    if (isMongoConnected) {
        try { await User.create(newUser); } catch (_) {}
    }

    const { passwordHash, ...publicUser } = newUser;
    res.status(201).json({ success: true, storage: 'data/users.json', user: publicUser });
});

/**
 * POST /api/auth/signup & POST /api/auth/login — Unified Auth Endpoints
 * Reads/writes data/users.json AND syncs with MongoDB
 */
app.post('/api/auth/signup', async (req, res) => {
    const { fullName, email, rollNo, department, password, passwordHash } = req.body;
    if (!fullName || !email || !rollNo || !department) {
        return res.status(400).json({ success: false, message: 'Please fill in every field.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (!/^[a-z0-9._-]+@bmu\.edu\.in$/i.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Use your official @bmu.edu.in email ID.' });
    }

    const users = await readJsonFile(USERS_JSON_PATH, []);
    if (users.some(u => u.email === cleanEmail)) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    if (users.some(u => u.rollNo === String(rollNo).trim())) {
        return res.status(409).json({ success: false, message: 'An account with this roll / enrollment number already exists.' });
    }

    const finalHash = passwordHash || hashPassword(password || 'Campus@123');
    const newUser = {
        id: crypto.randomUUID ? crypto.randomUUID() : 'u' + Date.now(),
        fullName: String(fullName).trim(),
        email: cleanEmail,
        rollNo: String(rollNo).trim(),
        department: String(department).trim(),
        passwordHash: finalHash,
        createdAt: new Date().toISOString()
    };

    users.push(newUser);
    await writeJsonFile(USERS_JSON_PATH, users);

    if (isMongoConnected) {
        try { await User.create(newUser); } catch (_) {}
    }

    const { passwordHash: _, ...publicUser } = newUser;
    res.status(201).json({ success: true, user: publicUser });
});

app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const users = await readJsonFile(USERS_JSON_PATH, []);
    let user = users.find(u => u.email === cleanEmail);

    if (!user && isMongoConnected) {
        const mongoUser = await User.findOne({ email: cleanEmail }).lean();
        if (mongoUser) user = mongoUser;
    }

    if (!user || !verifyPassword(password || '', user.passwordHash)) {
        return res.status(401).json({ success: false, message: 'Incorrect email or password.' });
    }

    const { passwordHash, _id, __v, ...publicUser } = user;
    res.json({ success: true, user: publicUser });
});

/**
 * GET /api/json/menu & POST /api/json/menu — Fetch/Save Menu Items in data/menu.json
 */
app.get('/api/json/menu', async (req, res) => {
    let menu = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
    const { category, diet, q } = req.query;
    if (category && category !== 'all') menu = menu.filter(m => m.category === category);
    if (diet && diet !== 'all') {
        menu = menu.filter(m => diet === 'chef' ? m.tag === 'chef-special' : m.diet === diet);
    }
    if (q) {
        const query = q.toLowerCase();
        menu = menu.filter(m => m.name.toLowerCase().includes(query) || (m.desc && m.desc.toLowerCase().includes(query)));
    }
    res.json({ success: true, storage: 'data/menu.json', count: menu.length, items: menu });
});

app.post('/api/json/menu', async (req, res) => {
    const { id, name, category, diet, tag, price, prep, desc, image } = req.body;
    if (!name || price === undefined) {
        return res.status(400).json({ success: false, message: 'Dish name and price are required.' });
    }
    const menu = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
    const itemId = id || String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (menu.some(m => m.id === itemId)) {
        return res.status(409).json({ success: false, message: `Dish with id '${itemId}' already exists.` });
    }
    const newItem = {
        id: itemId,
        name: String(name).trim(),
        category: category || 'snacks',
        diet: diet || 'veg',
        tag: tag || '',
        price: Number(price),
        prep: Number(prep ?? 5),
        desc: desc || '',
        image: image || 'images/veg-momos.jpg',
        available: true
    };
    menu.push(newItem);
    await writeJsonFile(MENU_JSON_PATH, menu);

    if (isMongoConnected) {
        try { await MenuItem.create(newItem); } catch (_) {}
    }
    res.status(201).json({ success: true, storage: 'data/menu.json', item: newItem });
});

/**
 * GET /api/json/orders & POST /api/json/orders — Fetch/Save Orders in data/orders.json
 */
app.get('/api/json/orders', async (req, res) => {
    const orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
    res.json({ success: true, storage: 'data/orders.json', count: orders.length, orders });
});

app.post('/api/json/orders', async (req, res) => {
    const orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
    const body = req.body;
    if (!Array.isArray(body.items) || body.items.length === 0) {
        return res.status(400).json({ success: false, message: 'Order must contain at least one item.' });
    }

    const subtotal = body.subtotal || body.items.reduce((sum, i) => sum + (Number(i.price) * Number(i.qty || 1)), 0);
    const packagingFee = body.packagingFee ?? (body.items.reduce((sum, i) => sum + Number(i.qty || 1), 0) * 5);
    const subsidy = body.subsidy ?? Math.floor(subtotal * 0.05);
    const total = body.total ?? (subtotal + packagingFee - subsidy);

    const newOrder = {
        orderId: body.orderId || ('QB-' + Math.floor(85000 + Math.random() * 14000)),
        token: body.token || Math.floor(10 + Math.random() * 90),
        studentName: body.studentName || 'Anant Yadav',
        studentEmail: body.studentEmail || 'anant.yadav.25cse@bmu.edu.in',
        items: body.items,
        subtotal,
        packagingFee,
        subsidy,
        total,
        slot: body.slot || 'Lunch Slot 1 (12:15 PM – 12:30 PM)',
        counter: body.counter || 'Counter #02 (BMU Sketch Cafe)',
        paymentMethod: body.paymentMethod || 'Paid via UPI',
        status: body.status || 'done',
        month: 'this',
        notes: body.notes || '',
        noCutlery: body.noCutlery !== undefined ? Boolean(body.noCutlery) : true,
        placedAt: body.placedAt || ('Placed Today, ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })),
        createdAt: new Date().toISOString()
    };

    orders.unshift(newOrder);
    await writeJsonFile(ORDERS_JSON_PATH, orders);

    if (isMongoConnected) {
        try { await Order.create(newOrder); } catch (_) {}
    }

    res.status(201).json({ success: true, storage: 'data/orders.json', order: newOrder });
});

// ============================================================================
// 4. CRUD OPERATIONS USING EXPRESS APIs TO MANAGE DATA IN MONGODB
//    (Supports /api/orders, /api/menu, /api/users AND /api/mongo/* aliases)
// ============================================================================

// -------------------- ORDERS CRUD (MongoDB + JSON Sync) --------------------

/**
 * CREATE Order — POST /api/orders (or /api/mongo/orders)
 */
app.post(['/api/orders', '/api/mongo/orders'], async (req, res) => {
    try {
        const body = req.body;
        if (!Array.isArray(body.items) || body.items.length === 0) {
            return res.status(400).json({ success: false, message: 'Order items array is required.' });
        }

        const subtotal = body.subtotal ?? body.items.reduce((s, it) => s + (Number(it.price) * Number(it.qty || 1)), 0);
        const packagingFee = body.packagingFee ?? (body.items.reduce((s, it) => s + Number(it.qty || 1), 0) * 5);
        const subsidy = body.subsidy ?? Math.floor(subtotal * 0.05);
        const total = body.total ?? (subtotal + packagingFee - subsidy);

        const orderData = {
            orderId: body.orderId || ('QB-' + Math.floor(85000 + Math.random() * 14000)),
            token: body.token || Math.floor(10 + Math.random() * 90),
            studentName: body.studentName || 'Anant Yadav',
            studentEmail: body.studentEmail || 'anant.yadav.25cse@bmu.edu.in',
            items: body.items,
            subtotal,
            packagingFee,
            subsidy,
            total,
            slot: body.slot || 'Lunch Slot 1 (12:15 PM – 12:30 PM)',
            counter: body.counter || 'Counter #02 • Picked Up & Completed',
            paymentMethod: body.paymentMethod || 'Paid via UPI (GPAY-CAMPUS)',
            status: body.status || 'done',
            month: 'this',
            notes: body.notes || '',
            noCutlery: body.noCutlery !== undefined ? Boolean(body.noCutlery) : true,
            placedAt: body.placedAt || ('Placed Today, ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))
        };

        let savedOrder = orderData;
        if (isMongoConnected) {
            const doc = await Order.create(orderData);
            savedOrder = doc.toObject();
        }

        // Keep local JSON in sync
        const jsonOrders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
        jsonOrders.unshift({ ...orderData, createdAt: new Date().toISOString() });
        await writeJsonFile(ORDERS_JSON_PATH, jsonOrders);

        res.status(201).json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            order: savedOrder
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * READ All Orders — GET /api/orders (or /api/mongo/orders)
 */
app.get(['/api/orders', '/api/mongo/orders'], async (req, res) => {
    try {
        const { status, month, q } = req.query;
        let orders = [];

        if (isMongoConnected) {
            const filter = {};
            if (status && status !== 'all') filter.status = status;
            if (month && month !== 'all') filter.month = month;
            orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
        } else {
            orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
            if (status && status !== 'all') orders = orders.filter(o => o.status === status);
            if (month && month !== 'all') orders = orders.filter(o => o.month === month);
        }

        if (q) {
            const query = q.toLowerCase();
            orders = orders.filter(o =>
                o.orderId.toLowerCase().includes(query) ||
                (o.items && o.items.some(i => i.name.toLowerCase().includes(query)))
            );
        }

        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            count: orders.length,
            orders
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * READ Single Order by ID — GET /api/orders/:orderId
 */
app.get(['/api/orders/:orderId', '/api/mongo/orders/:orderId'], async (req, res) => {
    try {
        const targetId = req.params.orderId;
        let order = null;

        if (isMongoConnected) {
            order = await Order.findOne({ orderId: targetId }).lean();
        }
        if (!order) {
            const orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
            order = orders.find(o => o.orderId === targetId);
        }
        if (!order) {
            return res.status(404).json({ success: false, message: `Order ${targetId} not found.` });
        }

        res.json({ success: true, order });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * UPDATE Order by ID — PUT / PATCH /api/orders/:orderId
 * Supports updating status (e.g., preparing -> ready -> done -> cancelled), slot, notes, or items
 */
app.put(['/api/orders/:orderId', '/api/mongo/orders/:orderId'], updateOrderHandler);
app.patch(['/api/orders/:orderId', '/api/mongo/orders/:orderId'], updateOrderHandler);

async function updateOrderHandler(req, res) {
    try {
        const targetId = req.params.orderId;
        const updates = req.body;
        let updatedOrder = null;

        if (isMongoConnected) {
            updatedOrder = await Order.findOneAndUpdate(
                { orderId: targetId },
                { $set: updates },
                { new: true, runValidators: true }
            ).lean();
        }

        // Sync update in data/orders.json
        const orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
        const idx = orders.findIndex(o => o.orderId === targetId);
        if (idx !== -1) {
            orders[idx] = { ...orders[idx], ...updates };
            await writeJsonFile(ORDERS_JSON_PATH, orders);
            if (!updatedOrder) updatedOrder = orders[idx];
        }

        if (!updatedOrder) {
            return res.status(404).json({ success: false, message: `Order ${targetId} not found.` });
        }

        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            message: `Order ${targetId} updated successfully.`,
            order: updatedOrder
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
}

/**
 * DELETE Order by ID — DELETE /api/orders/:orderId
 */
app.delete(['/api/orders/:orderId', '/api/mongo/orders/:orderId'], async (req, res) => {
    try {
        const targetId = req.params.orderId;
        let deleted = null;

        if (isMongoConnected) {
            deleted = await Order.findOneAndDelete({ orderId: targetId }).lean();
        }

        const orders = await readJsonFile(ORDERS_JSON_PATH, INITIAL_ORDERS);
        const idx = orders.findIndex(o => o.orderId === targetId);
        if (idx !== -1) {
            const [removed] = orders.splice(idx, 1);
            await writeJsonFile(ORDERS_JSON_PATH, orders);
            if (!deleted) deleted = removed;
        }

        if (!deleted) {
            return res.status(404).json({ success: false, message: `Order ${targetId} not found.` });
        }

        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            message: `Order ${targetId} deleted successfully.`,
            deletedOrder: deleted
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// -------------------- MENU ITEMS CRUD (MongoDB + JSON Sync) --------------------

/**
 * READ All Menu Items — GET /api/menu (or /api/mongo/menu)
 */
app.get(['/api/menu', '/api/mongo/menu'], async (req, res) => {
    try {
        let items = [];
        if (isMongoConnected) {
            items = await MenuItem.find().lean();
        } else {
            items = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
        }
        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            count: items.length,
            items
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * CREATE Menu Item — POST /api/menu (or /api/mongo/menu)
 */
app.post(['/api/menu', '/api/mongo/menu'], async (req, res) => {
    try {
        const { id, name, category, diet, tag, price, prep, desc, image } = req.body;
        if (!name || price === undefined) {
            return res.status(400).json({ success: false, message: 'Name and price are required.' });
        }
        const itemData = {
            id: id || String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name: String(name).trim(),
            category: category || 'snacks',
            diet: diet || 'veg',
            tag: tag || '',
            price: Number(price),
            prep: Number(prep ?? 5),
            desc: desc || '',
            image: image || 'images/veg-momos.jpg',
            available: true
        };

        let created = itemData;
        if (isMongoConnected) {
            const doc = await MenuItem.create(itemData);
            created = doc.toObject();
        }

        const menu = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
        if (!menu.some(m => m.id === itemData.id)) {
            menu.push(itemData);
            await writeJsonFile(MENU_JSON_PATH, menu);
        }

        res.status(201).json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            item: created
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * UPDATE Menu Item — PUT /api/menu/:id (or /api/mongo/menu/:id)
 */
app.put(['/api/menu/:id', '/api/mongo/menu/:id'], async (req, res) => {
    try {
        const itemId = req.params.id;
        const updates = req.body;
        let updatedItem = null;

        if (isMongoConnected) {
            updatedItem = await MenuItem.findOneAndUpdate(
                { id: itemId },
                { $set: updates },
                { new: true }
            ).lean();
        }

        const menu = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
        const idx = menu.findIndex(m => m.id === itemId);
        if (idx !== -1) {
            menu[idx] = { ...menu[idx], ...updates };
            await writeJsonFile(MENU_JSON_PATH, menu);
            if (!updatedItem) updatedItem = menu[idx];
        }

        if (!updatedItem) {
            return res.status(404).json({ success: false, message: `Menu item '${itemId}' not found.` });
        }

        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            item: updatedItem
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

/**
 * DELETE Menu Item — DELETE /api/menu/:id (or /api/mongo/menu/:id)
 */
app.delete(['/api/menu/:id', '/api/mongo/menu/:id'], async (req, res) => {
    try {
        const itemId = req.params.id;
        let deletedItem = null;

        if (isMongoConnected) {
            deletedItem = await MenuItem.findOneAndDelete({ id: itemId }).lean();
        }

        const menu = await readJsonFile(MENU_JSON_PATH, INITIAL_MENU);
        const idx = menu.findIndex(m => m.id === itemId);
        if (idx !== -1) {
            const [removed] = menu.splice(idx, 1);
            await writeJsonFile(MENU_JSON_PATH, menu);
            if (!deletedItem) deletedItem = removed;
        }

        if (!deletedItem) {
            return res.status(404).json({ success: false, message: `Menu item '${itemId}' not found.` });
        }

        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            message: `Menu item '${itemId}' deleted.`,
            deletedItem
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// -------------------- USERS CRUD (MongoDB + JSON Sync) --------------------

app.get(['/api/users', '/api/mongo/users'], async (req, res) => {
    try {
        let users = [];
        if (isMongoConnected) {
            users = await User.find({}, { passwordHash: 0 }).lean();
        }
        if (!users.length) {
            const raw = await readJsonFile(USERS_JSON_PATH, []);
            users = raw.map(({ passwordHash, ...u }) => u);
        }
        res.json({
            success: true,
            database: isMongoConnected ? 'MongoDB' : 'Local JSON Fallback',
            count: users.length,
            users
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.put(['/api/users/:id', '/api/mongo/users/:id'], async (req, res) => {
    try {
        const userId = req.params.id;
        const { fullName, department, rollNo } = req.body;
        const updates = {};
        if (fullName) updates.fullName = fullName;
        if (department) updates.department = department;
        if (rollNo) updates.rollNo = rollNo;

        let updatedUser = null;
        if (isMongoConnected) {
            updatedUser = await User.findOneAndUpdate(
                { id: userId },
                { $set: updates },
                { new: true, projection: { passwordHash: 0 } }
            ).lean();
        }

        const users = await readJsonFile(USERS_JSON_PATH, []);
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1) {
            users[idx] = { ...users[idx], ...updates };
            await writeJsonFile(USERS_JSON_PATH, users);
            const { passwordHash, ...safe } = users[idx];
            if (!updatedUser) updatedUser = safe;
        }

        if (!updatedUser) {
            return res.status(404).json({ success: false, message: `User '${userId}' not found.` });
        }

        res.json({ success: true, user: updatedUser });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.delete(['/api/users/:id', '/api/mongo/users/:id'], async (req, res) => {
    try {
        const userId = req.params.id;
        let deletedUser = null;

        if (isMongoConnected) {
            deletedUser = await User.findOneAndDelete({ id: userId }).lean();
        }

        const users = await readJsonFile(USERS_JSON_PATH, []);
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1) {
            const [removed] = users.splice(idx, 1);
            await writeJsonFile(USERS_JSON_PATH, users);
            if (!deletedUser) deletedUser = removed;
        }

        if (!deletedUser) {
            return res.status(404).json({ success: false, message: `User '${userId}' not found.` });
        }

        res.json({ success: true, message: `User '${userId}' deleted.` });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// ============================================================================
// SERVER HEALTH & API OVERVIEW ENDPOINT
// ============================================================================
app.get('/api/status', (req, res) => {
    res.json({
        success: true,
        project: 'QuickBite Campus — BMU Pre-Order System',
        serverTime: new Date().toISOString(),
        mongoConnected: isMongoConnected,
        mongoUri: MONGO_URI,
        endpoints: {
            externalApis: ['GET /api/external/meals', 'GET /api/external/weather'],
            localJsonApis: ['GET /api/json/users', 'POST /api/json/users', 'GET /api/json/menu', 'POST /api/json/menu', 'GET /api/json/orders', 'POST /api/json/orders'],
            mongoCrudApis: [
                'GET /api/orders', 'POST /api/orders', 'GET /api/orders/:orderId', 'PUT /api/orders/:orderId', 'DELETE /api/orders/:orderId',
                'GET /api/menu', 'POST /api/menu', 'PUT /api/menu/:id', 'DELETE /api/menu/:id',
                'GET /api/users', 'PUT /api/users/:id', 'DELETE /api/users/:id'
            ]
        }
    });
});

// Root route serves index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log('============================================================');
        console.log(`QuickBite Campus Server running at http://localhost:${PORT}`);
        console.log(`API Status & Endpoints:        http://localhost:${PORT}/api/status`);
        console.log('============================================================');
    });
}

module.exports = app;
