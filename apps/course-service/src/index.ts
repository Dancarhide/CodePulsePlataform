import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { prisma } from '@codepulse/database';
import { createLogger } from '@codepulse/core-logger';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8002;
const logger = createLogger('CourseService');

app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'UP',
      service: 'Course Service',
      database: 'CONNECTED',
    });
  } catch (error) {
    logger.error('Database connection failed in health check', error);
    res.status(500).json({
      status: 'DOWN',
      service: 'Course Service',
      database: 'DISCONNECTED',
      error: String(error),
    });
  }
});

// Listar cursos publicados (con conteos de módulos e inscripciones)
app.get('/', async (req, res) => {
  try {
    const publishedOnly = req.query.publishedOnly !== 'false';
    const category = typeof req.query.categoria === 'string' ? req.query.categoria : undefined;
    const nivel = typeof req.query.nivel === 'string' ? req.query.nivel : undefined;

    const courses = await prisma.cursos.findMany({
      where: {
        eliminado_en: null,
        ...(publishedOnly ? { publicado: true } : {}),
        ...(category ? { categoria: category } : {}),
        ...(nivel && ['principiante', 'intermedio', 'avanzado'].includes(nivel)
          ? { nivel: nivel as 'principiante' | 'intermedio' | 'avanzado' }
          : {}),
      },
      orderBy: { creado_en: 'desc' },
      include: {
        instructor: {
          select: { id: true, nombres: true, apellido1: true, nombre_usuario: true, avatar_url: true },
        },
        _count: {
          select: { modulos: true, inscripciones: true, certificados: true },
        },
      },
    });

    res.json({ courses });
  } catch (error) {
    logger.error('Error listing courses', error);
    res.status(500).json({ error: 'Error al consultar cursos.' });
  }
});

// Obtener un curso por slug con módulos y lecciones ordenadas
app.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const course = await prisma.cursos.findFirst({
      where: { slug, eliminado_en: null },
      include: {
        instructor: {
          select: { id: true, nombres: true, apellido1: true, nombre_usuario: true, avatar_url: true },
        },
        modulos: {
          orderBy: { orden: 'asc' },
          include: {
            lecciones: {
              orderBy: { orden: 'asc' },
            },
          },
        },
        _count: {
          select: { inscripciones: true, certificados: true },
        },
      },
    });

    if (!course) {
      return res.status(404).json({ error: 'Curso no encontrado.' });
    }

    return res.json({ course });
  } catch (error) {
    logger.error('Error fetching course by slug', error);
    return res.status(500).json({ error: 'Error al obtener detalle del curso.' });
  }
});

// Obtener temario (módulos + lecciones) por ID de curso
app.get('/:id/modules', async (req, res) => {
  try {
    const { id } = req.params;
    const modules = await prisma.modulos.findMany({
      where: { id_curso: id },
      orderBy: { orden: 'asc' },
      include: {
        lecciones: {
          orderBy: { orden: 'asc' },
        },
      },
    });
    res.json({ modules });
  } catch (error) {
    logger.error('Error fetching course modules', error);
    res.status(500).json({ error: 'Error al obtener módulos del curso.' });
  }
});

app.listen(PORT, () => {
  logger.info(`[Course Service] running on port ${PORT}`);
});
