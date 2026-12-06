// Rutas del módulo Pronósticos  ->  /api/pronosticos
const express = require('express');
const c = require('../controllers/pronosticos.controller');

const router = express.Router();

router.get('/ejemplos', c.ejemplos);        // casos de práctica (van antes de /:id)
router.post('/calcular', c.calcular);       // pronostica una serie sin guardar
router.post('/comparar', c.comparar);       // compara métodos sobre la misma serie
router.post('/regresion', c.regresion);     // estima una regresión sin guardar
router.get('/', c.listar);                  // lista de conjuntos guardados
router.post('/', c.crear);                  // guarda un conjunto nuevo
router.get('/:id', c.obtener);              // un conjunto con sus datos
router.put('/:id', c.actualizar);           // reemplaza un conjunto
router.delete('/:id', c.eliminar);          // elimina un conjunto

module.exports = router;
