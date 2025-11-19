# Diseño de Interacción - Canvas Americana LMS

## Flujo de Usuario Principal
1. **Página de Inicio**: Usuario ingresa CI del estudiante y token de API opcional
2. **Autenticación**: Sistema valida credenciales y conecta con Canvas Americana
3. **Búsqueda**: Consulta a la API de Canvas Americana usando el CI como identificador
4. **Resultados**: Muestra dashboard completo con datos reales de Canvas

## Componentes de Interacción

### 1. Formulario de Conexión Canvas
- Campo para número de CI del estudiante
- Campo opcional para token de API personal
- Botón de conexión con animación de carga
- Mensajes de error específicos de Canvas
- Indicador de estado de conexión

### 2. Dashboard de Canvas
- Información sincronizada del estudiante desde Canvas
- Lista de cursos activos con calificaciones reales
- Gráficos de progreso basados en datos de Canvas
- Tareas pendientes y próximas fechas límite
- Botón de sincronización con Canvas

### 3. Gestión de API
- Validación de tokens de Canvas Americana
- Almacenamiento seguro de credenciales (sessionStorage)
- Indicadores de permisos de API
- Opción de desconexión y cambio de token

### 4. Estados de la Aplicación
- Estado inicial: Formulario de conexión
- Estado de autenticación: Validando con Canvas
- Estado de carga: Obteniendo datos del estudiante
- Estado de resultados: Dashboard completo
- Estado de error: Mensajes específicos de Canvas

## Comportamiento con Canvas Americana
- Conexión directa a https://americana.instructure.com/api/v1
- Búsqueda de estudiantes por número de documento
- Obtención de cursos, calificaciones y tareas
- Sincronización en tiempo real con Canvas
- Manejo de límites de rate de la API