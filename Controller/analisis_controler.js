const database = require('../database/conexion');
const analisisService = require('../Services/analisisService');

class AnalisisController {
    constructor() { }

    async crearAnalisis(req, res) {
        let Probabilidad_diabetes;
        const {
            id_paciente,
            glucosa,
            insulina,
            numero_de_embarazos,
            presion_arterial,
            grosor_de_piel,
            indice_de_masa_corporal,
            funcion_de_herencia,
            edad
        } = req.body;

        const features = [
            numero_de_embarazos,
            glucosa,
            presion_arterial,
            grosor_de_piel,
            insulina,
            indice_de_masa_corporal,
            funcion_de_herencia,
            edad
        ];

        try {
            // Llama al servicio que consulta el microservicio de modelo
            Probabilidad_diabetes = await analisisService.getProbability(features);
        } catch (error) {
            Probabilidad_diabetes = null;
        }

        // Validación: no registrar si la probabilidad es null o 0
        if (Probabilidad_diabetes === null || Probabilidad_diabetes === 0) {
            return res.status(400).json({ message: 'No se pudo obtener una probabilidad válida del modelo. El análisis no será registrado.' });
        }

        database.query(
            'INSERT INTO analisis (id_paciente, glucosa, insulina, numero_de_embarazos, presion_arterial, grosor_de_piel, indice_de_masa_corporal, funcion_de_herencia, edad, probabilidad_diabetes, fecha_de_analisis) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id_analisis',
            [
                id_paciente,
                glucosa,
                insulina,
                numero_de_embarazos,
                presion_arterial,
                grosor_de_piel,
                indice_de_masa_corporal,
                funcion_de_herencia,
                edad,
                Probabilidad_diabetes,
                new Date()
            ],
            (error, result) => {
                if (error) {
                    return res.status(500).json({ message: 'No se pudo crear el analisis' });
                }
                return res.status(201).json({ message: 'Análisis creado', id: result.rows[0].id_analisis });
            }
        );
    }

    obtenerAnalisis(req, res) {
        const id_paciente = req.params.id_paciente || req.params.id;
        const {
            fecha_inicio,
            hora_inicio,
            fecha_hora_inicio,
            fecha_fin,
            hora_fin,
            fecha_hora_fin
        } = req.query;

        const condiciones = ['id_paciente = $1'];
        const valores = [id_paciente];

        const completarHora = (hora, segundos) => (hora.length === 5 ? `${hora}:${segundos}` : hora);

        const inicio = fecha_hora_inicio || (fecha_inicio ? `${fecha_inicio}T${hora_inicio ? completarHora(hora_inicio, '00') : '00:00:00'}` : null);
        const fin = fecha_hora_fin || (fecha_fin ? `${fecha_fin}T${hora_fin ? completarHora(hora_fin, '59') : '23:59:59'}` : null);

        if (inicio) {
            valores.push(inicio);
            condiciones.push(`fecha_de_analisis >= $${valores.length}`);
        } else if (hora_inicio) {
            valores.push(completarHora(hora_inicio, '00'));
            condiciones.push(`fecha_de_analisis::time >= $${valores.length}::time`);
        }

        if (fin) {
            valores.push(fin);
            condiciones.push(`fecha_de_analisis <= $${valores.length}`);
        } else if (hora_fin) {
            valores.push(completarHora(hora_fin, '59'));
            condiciones.push(`fecha_de_analisis::time <= $${valores.length}::time`);
        }

        const query = `SELECT * FROM analisis WHERE ${condiciones.join(' AND ')} ORDER BY fecha_de_analisis DESC, id_analisis DESC`;

        database.query(
            query,
            valores,
            (error, result) => {
                if (error) {
                    return res.status(500).json({ message: 'No se pudieron obtener los analisis del paciente' });
                }
                return res.status(200).json(result.rows);
            }
        );
    }

    obtenerUltimoAnalisis(req, res) {
        const id_paciente = req.params.id_paciente || req.params.id;

        database.query(
            'SELECT * FROM analisis WHERE id_paciente = $1 ORDER BY fecha_de_analisis DESC NULLS LAST, id_analisis DESC LIMIT 1',
            [id_paciente],
            (error, result) => {
                if (error) {
                    return res.status(500).json({ message: 'No se pudo obtener el ultimo analisis del paciente' });
                }
                if (result.rows.length === 0) {
                    return res.status(404).json({ message: 'El paciente no tiene analisis registrados' });
                }
                return res.status(200).json(result.rows[0]);
            }
        );
    }

    obtenerProbabilidad(req, res) {
        const id_paciente = req.params.id_paciente || req.params.id_usuario;
        try {
            database.query(
                'SELECT probabilidad_diabetes FROM analisis WHERE id_paciente = $1 ORDER BY id_analisis DESC LIMIT 1',
                [id_paciente],
                (error, result) => {
                    if (error) {
                        return res.status(500).json({ message: 'No se pudo obtener la probabilidad' });
                    }
                    if (result.rows.length === 0) {
                        return res.status(404).json({ message: 'No se encontró probabilidad para este usuario' });
                    }
                    return res.status(200).json(result.rows[0]);
                }
            );
        } catch (error) {
            return res.status(500).json({ message: 'Error interno al consultar la probabilidad' });
        }
    }

    eliminarAnalisis(req, res) {
        const id_paciente = req.params.id_paciente || req.params.id;

        database.query(
            'DELETE FROM analisis WHERE id_paciente = $1 RETURNING *',
            [id_paciente],
            (error, result) => {
                if (error) {
                    return res.status(500).json({ message: 'No se pudieron eliminar los analisis del paciente' });
                }
                if (result.rows.length === 0) {
                    return res.status(404).json({ message: 'No se encontró ningún análisis para eliminar' });
                }
                return res.status(200).json(result.rows[0]);
            }
        );
    }
}

module.exports = new AnalisisController();