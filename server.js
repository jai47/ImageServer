require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const app = express();
let PORT = process.env.PORT || 8080;
const serverURL = 'http://localhost:' + PORT; // Change this to your server URL

// Middleware

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                imgSrc: [
                    "'self'",
                    'http://localhost:3000',
                    'http://localhost:8080',
                    'https://cdn.xcubit.in',
                    'https://xcubit.in',
                    'https://www.xcubit.in',
                    'data:',
                ],
                connectSrc: [
                    "'self'",
                    'http://localhost:3000',
                    'https://cdn.xcubit.in',
                    'https://xcubit.in',
                    'https://www.xcubit.in',
                ],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                frameSrc: ['*'],
            },
        },
        crossOriginResourcePolicy: {
            policy: 'cross-origin',
        },
    })
); // Secure HTTP headers

// Setup logging
const logDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir);
}
const accessLogStream = fs.createWriteStream(path.join(logDir, 'access.log'), {
    flags: 'a',
});
app.use(morgan('combined', { stream: accessLogStream }));
app.use(express.json());

// CORS Config: allow specific origins
app.use(
    cors({
        origin: ['http://localhost:3000', 'https://xcubit.in'],
        methods: ['POST', 'GET', 'DELETE'],
        allowedHeaders: ['Content-Type'],
        optionsSuccessStatus: 200,
    })
);

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// Multer setup without file filter (accept all files)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        // Sanitize and create a unique filename
        const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
        const uniqueName = `${Date.now()}-${safeName}`;
        cb(null, uniqueName);
    },
});

const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'application/vnd.ms-powerpoint',
        ];

        if (
            !file.mimetype.startsWith('image/') &&
            !allowedTypes.includes(file.mimetype)
        ) {
            return cb(
                new Error('Only images, PDFs, and PPT/PPTX files are allowed')
            );
        }
        cb(null, true);
    },
    limits: { fileSize: 20 * 1024 * 1024 },
});

// Welcome route
app.get('/', (req, res) => {
    res.send('Welcome to the File Upload Server!');
});

// Serve uploaded files
app.use('/uploads', (req, res, next) => {
    res.setHeader('X-Frame-Options', 'ALLOWALL'); // allow iframe embedding
    next();
});

app.use('/uploads', (req, res, next) => {
    res.setHeader(
        'Content-Security-Policy',
        'frame-ancestors http://localhost:3000 https://xcubit.in'
    );
    next();
});

app.use(
    '/uploads',
    express.static('uploads', {
        index: false,
        redirect: false,
    })
);

// Upload endpoint (accepts any file)
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const fileUrl = `${serverURL}/uploads/${req.file.filename}`;
    res.json({ url: fileUrl });
});

// Delete endpoint
app.delete('/delete/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = path.join(uploadDir, filename);
    if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'File not found' });
    }

    fs.unlinkSync(filePath);
    res.status(200).json({ message: 'File deleted successfully' });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK' });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(
        `File upload server running at http://localhost:${process.env.PORT}`
    );
});
