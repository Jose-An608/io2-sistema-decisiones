// Rutas del módulo Programación dinámica  ->  /api/pd
const express = require('express');
const c = require('../controllers/pd.controller');

const router = express.Router();

router.get('/ejemplos', c.ejemplos);     // casos de práctica (van antes de /:id)
router.post('/calcular', c.calcular);    // resuelve sin guardar
router.get('/', c.listar);               // lista de problemas guardados
router.post('/', c.crear);               // guarda un problema nuevo
router.get('/:id', c.obtener);           // un problema con sus datos
router.put('/:id', c.actualizar);        // reemplaza un problema
router.delete('/:id', c.eliminar);       // elimina un problema

module.exports = router;
