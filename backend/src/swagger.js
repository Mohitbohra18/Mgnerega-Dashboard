// src/swagger.js
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');
const path = require('path');

const router = express.Router();
const swaggerDoc = YAML.load(path.join(__dirname, '..', 'swagger.yaml'));

router.use('/', swaggerUi.serve, swaggerUi.setup(swaggerDoc, { explorer: true }));

module.exports = router;
