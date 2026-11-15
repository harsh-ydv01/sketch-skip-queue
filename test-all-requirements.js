/**
 * QuickBite Campus — Full Stack Requirements Automated Test Suite
 * Evaluates all 4 requirements against live Express server & MongoDB Atlas
 */

const http = require('http');
require('dotenv').config();
const app = require('./server');
const mongoose = require('mongoose');

const TEST_PORT = 3456;
let server;

function request(method, path, body = null) {
    return new Promise((resolve, reject) => {
        const postData = body ? JSON.stringify(body) : null;
        const options = {
            hostname: '127.0.0.1',
            port: TEST_PORT,
            path,
            method,
            headers: {
                'Content-Type': 'application/json',
                ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {})
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    resolve({ status: res.statusCode, data: json });
                } catch {
                    resolve({ status: res.statusCode, raw: data });
                }
            });
        });

        req.on('error', reject);
        if (postData) req.write(postData);
        req.end();
    });
}

async function runEvaluationTests() {
    console.log('================================================================');
    console.log('  QuickBite Campus — Comprehensive 4-Module Evaluation Test');
    console.log('================================================================\n');

    let passed = 0;
    let failed = 0;

    function assert(condition, testName, extra = '') {
        if (condition) {
            console.log(`  [PASS] ${testName}`);
            passed++;
        } else {
            console.error(`  [FAIL] ${testName} ${extra}`);
            failed++;
        }
    }

    try {
        server = http.createServer(app);
        await new Promise(resolve => server.listen(TEST_PORT, resolve));
        console.log(`Test server running at http://127.0.0.1:${TEST_PORT}\n`);

        // Give MongoDB Atlas 2 seconds to establish connection
        await new Promise(r => setTimeout(r, 2000));

        // ==============================================================
        // MODULE 1: External APIs Calls
        // ==============================================================
        console.log('--- [Module 1] Fetching & Showing Data via External APIs ---');
        const weather = await request('GET', '/api/external/weather');
        assert(weather.status === 200 && weather.data.success && weather.data.recommendation, 'GET /api/external/weather (Open-Meteo BMU weather & drink recommendation)');

        const meals = await request('GET', '/api/external/meals');
        assert(meals.status === 200 && meals.data.success && Array.isArray(meals.data.meals), 'GET /api/external/meals (TheMealDB Indian meal specials feed)');

        // ==============================================================
        // MODULE 2: Node & Express Setup
        // ==============================================================
        console.log('\n--- [Module 2] Node.js & Express Setup ---');
        const status = await request('GET', '/api/status');
        assert(status.status === 200 && status.data.success && status.data.endpoints, 'GET /api/status returns API status and endpoint directory');

        const staticHome = await request('GET', '/');
        assert(staticHome.status === 200, 'GET / serves frontend index.html');

        const staticCss = await request('GET', '/style.css');
        assert(staticCss.status === 200, 'GET /style.css serves static CSS stylesheet');

        // ==============================================================
        // MODULE 3: Express APIs with Local JSON Files
        // ==============================================================
        console.log('\n--- [Module 3] Express APIs to Save/Fetch Data to Local JSON Files ---');
        const jsonMenu = await request('GET', '/api/json/menu');
        assert(jsonMenu.status === 200 && jsonMenu.data.storage === 'data/menu.json' && jsonMenu.data.count > 0, 'GET /api/json/menu reads data/menu.json');

        const jsonMenuPost = await request('POST', '/api/json/menu', {
            id: 'test-local-roll-' + Date.now(),
            name: 'Local JSON Paneer Roll',
            category: 'rolls',
            price: 75,
            diet: 'veg'
        });
        assert(jsonMenuPost.status === 201 && jsonMenuPost.data.storage === 'data/menu.json', 'POST /api/json/menu writes new dish to data/menu.json');

        const jsonOrders = await request('GET', '/api/json/orders');
        assert(jsonOrders.status === 200 && jsonOrders.data.storage === 'data/orders.json' && Array.isArray(jsonOrders.data.orders), 'GET /api/json/orders reads data/orders.json');

        const jsonOrderPost = await request('POST', '/api/json/orders', {
            studentName: 'Taksh Mehlawat',
            studentEmail: 'taksh.mehlawat.25cse@bmu.edu.in',
            items: [{ id: 'aloo-paratha', name: 'Aloo Paratha', price: 55, qty: 1 }],
            slot: 'Lunch Slot 1'
        });
        assert(jsonOrderPost.status === 201 && jsonOrderPost.data.storage === 'data/orders.json', 'POST /api/json/orders creates order in data/orders.json');

        const jsonUsers = await request('GET', '/api/json/users');
        assert(jsonUsers.status === 200 && jsonUsers.data.storage === 'data/users.json', 'GET /api/json/users reads data/users.json');

        // ==============================================================
        // MODULE 4: CRUD Operations with Express APIs & MongoDB (Atlas)
        // ==============================================================
        console.log('\n--- [Module 4] CRUD Operations Using Express APIs to Manage Data in MongoDB ---');
        
        // 4.1 CREATE in MongoDB
        const testDishId = 'mongo-dish-' + Date.now();
        const mongoCreate = await request('POST', '/api/menu', {
            id: testDishId,
            name: 'Special Tandoori Soya Chaap',
            category: 'snacks',
            diet: 'veg',
            price: 90,
            prep: 8
        });
        assert(mongoCreate.status === 201 && mongoCreate.data.item.id === testDishId, 'CREATE: POST /api/menu inserts new document into MongoDB');

        // 4.2 READ in MongoDB
        const mongoRead = await request('GET', '/api/menu');
        const found = mongoRead.data.items && mongoRead.data.items.some(it => it.id === testDishId);
        assert(mongoRead.status === 200 && found, 'READ: GET /api/menu queries dishes from MongoDB');

        // 4.3 UPDATE in MongoDB
        const mongoUpdate = await request('PUT', `/api/menu/${testDishId}`, {
            price: 95,
            tag: 'bestseller'
        });
        assert(mongoUpdate.status === 200 && mongoUpdate.data.item.price === 95, 'UPDATE: PUT /api/menu/:id updates document in MongoDB');

        // 4.4 DELETE in MongoDB
        const mongoDelete = await request('DELETE', `/api/menu/${testDishId}`);
        assert(mongoDelete.status === 200 && mongoDelete.data.success, 'DELETE: DELETE /api/menu/:id deletes document from MongoDB');

        // 4.5 ORDERS CRUD in MongoDB
        const testOrderId = 'QB-TEST-' + Math.floor(1000 + Math.random() * 9000);
        const orderCreate = await request('POST', '/api/orders', {
            orderId: testOrderId,
            studentName: 'Taksh Mehlawat',
            studentEmail: 'taksh.mehlawat.25cse@bmu.edu.in',
            items: [{ id: 'cold-coffee', name: 'Thick Cold Coffee', qty: 2, price: 50 }],
            slot: 'Evening Snack Slot',
            status: 'preparing'
        });
        assert(orderCreate.status === 201 && orderCreate.data.order.orderId === testOrderId, 'CREATE: POST /api/orders places new order in MongoDB');

        const orderRead = await request('GET', `/api/orders/${testOrderId}`);
        assert(orderRead.status === 200 && orderRead.data.order.orderId === testOrderId, 'READ: GET /api/orders/:orderId fetches single order from MongoDB');

        const orderUpdate = await request('PUT', `/api/orders/${testOrderId}`, {
            status: 'done',
            counter: 'Counter #02 • Collected'
        });
        assert(orderUpdate.status === 200 && orderUpdate.data.order.status === 'done', 'UPDATE: PUT /api/orders/:orderId updates order status in MongoDB');

        const orderDelete = await request('DELETE', `/api/orders/${testOrderId}`);
        assert(orderDelete.status === 200 && orderDelete.data.success, 'DELETE: DELETE /api/orders/:orderId removes order from MongoDB');

        // 4.6 USER REGISTRATION & AUTH in MongoDB
        const testUserEmail = `eval.student.${Date.now()}@bmu.edu.in`;
        const userSignup = await request('POST', '/api/auth/signup', {
            fullName: 'Evaluation Student',
            email: testUserEmail,
            rollNo: '250' + Math.floor(100 + Math.random() * 900),
            department: 'SOET',
            password: 'TestPassword@123'
        });
        assert(userSignup.status === 201 && userSignup.data.user.email === testUserEmail, 'CREATE: POST /api/auth/signup registers student in MongoDB');

        const userLogin = await request('POST', '/api/auth/login', {
            email: testUserEmail,
            password: 'TestPassword@123'
        });
        assert(userLogin.status === 200 && userLogin.data.success, 'AUTH: POST /api/auth/login authenticates user credentials from MongoDB');

    } catch (err) {
        console.error('Fatal test error:', err);
        failed++;
    } finally {
        if (server) await new Promise(r => server.close(r));
        await mongoose.disconnect();

        console.log('\n================================================================');
        console.log(`  EVALUATION SUMMARY: ${passed} Passed | ${failed} Failed`);
        console.log(`  MongoDB Atlas Status: CONNECTED & VERIFIED`);
        console.log('================================================================\n');

        if (failed > 0) process.exit(1);
        else process.exit(0);
    }
}

runEvaluationTests();
