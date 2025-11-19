# Estructura del Proyecto - Canvas Americana LMS

## Archivos Principales

### 1. index.html - Página de Conexión
- **Propósito:** Formulario de conexión a Canvas Americana
- **Contenido:** 
  - Hero section con branding institucional
  - Formulario de ingreso de CI y token API
  - Validación de conexión a Canvas
  - Instrucciones de uso y configuración
  - Footer con información institucional

### 2. results.html - Dashboard Canvas
- **Propósito:** Visualización completa de datos de Canvas Americana
- **Contenido:**
  - Información sincronizada del estudiante
  - Lista de cursos con calificaciones reales
  - Gráficos de progreso y rendimiento
  - Tareas pendientes y próximas entregas
  - Botón de sincronización con Canvas

### 3. main.js - Lógica de Canvas Americana
- **Propósito:** Integración completa con API de Canvas
- **Funciones:**
  - Autenticación con Canvas Americana
  - Búsqueda de estudiantes por CI
  - Obtención de cursos y calificaciones
  - Procesamiento de datos de Canvas
  - Manejo de errores específicos de Canvas

### 4. resources/ - Recursos Institucionales
- **Imágenes:** Logo Canvas Americana, fondos institucionales
- **Iconos:** Conjunto personalizado para la institución
- **Gráficos:** Plantillas de visualización de datos

## Funcionalidades Canvas Americana

### Frontend
- Diseño responsivo con tema institucional
- Animaciones con Anime.js
- Gráficos interactivos con ECharts
- Validación en tiempo real
- Manejo de estados de carga

### Backend (Integración Canvas)
- Conexión a https://americana.instructure.com/api/v1
- Autenticación con tokens de API
- Búsqueda de usuarios por documento
- Obtención de cursos inscritos
- Extracción de calificaciones y progreso

## Flujo de Datos Canvas
1. Usuario ingresa CI y token API
2. Sistema valida token con Canvas Americana
3. Búsqueda de usuario por número de documento
4. Obtención de cursos y enrollments
5. Extracción de calificaciones y tareas
6. Renderizado de dashboard con datos reales
7. Sincronización opcional con Canvas