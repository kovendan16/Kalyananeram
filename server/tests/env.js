const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.LOCAL_UPLOAD_DIR = path.join(os.tmpdir(), `kn-test-uploads-${process.pid}`);
process.env.STORAGE_DRIVER = 'local';
