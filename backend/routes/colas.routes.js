// Rutas del módulo Teoría de colas  ->  /api/colas
const express = require('express');
const c = require('../controllers/colas.controller');

const router = express.Router();

router.get('/ejemplos', c.ejemplos);      // casos de práctica (van antes de /:id)
router.post('/calcular', c.calcular);     // calcula sin guardar
router.get('/', c.listar);                // lista de escenarios guardados
router.post('/', c.crear);                // guarda un escenario nuevo
router.get('/:id', c.obtener);            // un escenario
router.put('/:id', c.actualizar);         // reemplaza un escenario
router.delete('/:id', c.eliminar);        // elimina un escenario

module.exports = router;
