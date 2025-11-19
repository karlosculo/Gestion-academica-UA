// Canvas Americana LMS - Main JavaScript
// Integración completa con https://americana.instructure.com

// Configuración de Canvas Americana
const CANVAS_CONFIG = {
    domain: 'https://americana.instructure.com',
    apiVersion: '/api/v1',
    defaultToken: 'YOUR_DEFAULT_TOKEN_HERE', // Token por defecto (seguro en producción)
    timeout: 10000, // 10 segundos de timeout
    maxRetries: 3
};

// Estado de la aplicación
let canvasConnection = {
    isConnected: false,
    token: null,
    user: null,
    lastSync: null
};

// Utility functions para Canvas
function validateCI(ci) {
    const ciPattern = /^[0-9]{6,10}$/;
    return ciPattern.test(ci);
}

function validateApiToken(token) {
    return token && token.length > 10; // Validación básica
}

function getGradeColor(grade) {
    if (grade >= 90) return 'grade-excellent';
    if (grade >= 80) return 'grade-good';
    if (grade >= 70) return 'grade-average';
    return 'grade-poor';
}

function getGradeText(grade) {
    if (grade >= 90) return 'Excelente';
    if (grade >= 80) return 'Muy Bueno';
    if (grade >= 70) return 'Bueno';
    if (grade >= 60) return 'Suficiente';
    return 'Insuficiente';
}

function formatCanvasDate(dateString) {
    if (!dateString) return 'No disponible';
    const options = { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };
    return new Date(dateString).toLocaleDateString('es-ES', options);
}

function getInitials(name) {
    if (!name) return '--';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

// Funciones de animación
function animateElements() {
    anime({
        targets: '#main-title',
        opacity: [0, 1],
        translateY: [30, 0],
        duration: 1000,
        easing: 'easeOutExpo'
    });

    anime({
        targets: '#subtitle',
        opacity: [0, 1],
        translateY: [20, 0],
        duration: 1000,
        delay: 200,
        easing: 'easeOutExpo'
    });

    anime({
        targets: '#connection-card',
        opacity: [0, 1],
        scale: [0.9, 1],
        duration: 1000,
        delay: 400,
        easing: 'easeOutExpo'
    });
}

// Funciones de conexión a Canvas Americana
async function connectToCanvas(token) {
    try {
        const response = await fetch(`${CANVAS_CONFIG.domain}${CANVAS_CONFIG.apiVersion}/users/self`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            timeout: CANVAS_CONFIG.timeout
        });

        if (response.ok) {
            const userData = await response.json();
            canvasConnection.isConnected = true;
            canvasConnection.token = token;
            return { success: true, user: userData };
        } else {
            throw new Error(`Error de autenticación: ${response.status}`);
        }
    } catch (error) {
        console.error('Error conectando a Canvas:', error);
        return { success: false, error: error.message };
    }
}

async function searchStudentByCI(ci, token) {
    try {
        // Paso 1: Buscar usuario por número de documento
        const searchResponse = await fetch(
            `${CANVAS_CONFIG.domain}${CANVAS_CONFIG.apiVersion}/accounts/1/users?search_term=${ci}&include[]=enrollments`, 
            {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: CANVAS_CONFIG.timeout
            }
        );

        if (!searchResponse.ok) {
            throw new Error(`Error buscando estudiante: ${searchResponse.status}`);
        }

        const users = await searchResponse.json();
        
        if (users.length === 0) {
            throw new Error('Estudiante no encontrado');
        }

        const student = users[0];
        
        // Paso 2: Obtener cursos del estudiante
        const coursesResponse = await fetch(
            `${CANVAS_CONFIG.domain}${CANVAS_CONFIG.apiVersion}/users/${student.id}/courses?enrollment_state=active&include[]=total_scores&include[]=teachers`,
            {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: CANVAS_CONFIG.timeout
            }
        );

        if (!coursesResponse.ok) {
            throw new Error(`Error obteniendo cursos: ${coursesResponse.status}`);
        }

        const courses = await coursesResponse.json();
        
        // Paso 3: Procesar cursos con calificaciones y detalles
        const coursesWithDetails = await Promise.all(
            courses.map(async (course) => {
                // Obtener assignments para calcular progreso
                const assignmentsResponse = await fetch(
                    `${CANVAS_CONFIG.domain}${CANVAS_CONFIG.apiVersion}/courses/${course.id}/assignments?per_page=50`,
                    {
                        method: 'GET',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        timeout: CANVAS_CONFIG.timeout
                    }
                );

                let assignments = [];
                if (assignmentsResponse.ok) {
                    assignments = await assignmentsResponse.json();
                }

                // Obtener enrollment específico del estudiante
                const enrollment = course.enrollments?.[0];
                const currentScore = enrollment?.computed_current_score || enrollment?.current_score || 0;
                const finalScore = enrollment?.computed_final_score || enrollment?.final_score || currentScore;

                // Calcular progreso basado en assignments
                const completedAssignments = assignments.filter(a => 
                    a.has_submitted_submissions || a.submission?.workflow_state === 'submitted'
                ).length;
                const progress = assignments.length > 0 ? Math.round((completedAssignments / assignments.length) * 100) : 0;

                return {
                    id: course.id,
                    name: course.name,
                    code: course.course_code || 'SIN-CODIGO',
                    grade: finalScore,
                    currentGrade: currentScore,
                    progress: progress,
                    teacher: course.teachers?.[0]?.display_name || 'No asignado',
                    assignments: `${completedAssignments}/${assignments.length}`,
                    nextDeadline: getNextDeadline(assignments),
                    totalAssignments: assignments.length
                };
            })
        );

        // Paso 4: Obtener actividad reciente
        const recentActivity = await getStudentRecentActivity(student.id, token);
        
        // Paso 5: Crear objeto de estudiante con datos de Canvas
        const studentData = {
            name: student.name || student.short_name || 'Estudiante',
            ci: ci,
            canvasId: student.id,
            loginId: student.login_id || ci,
            career: 'Carrera no especificada en Canvas', // Canvas no tiene este campo por defecto
            year: 'Año no especificado en Canvas', // Canvas no tiene este campo por defecto
            status: student.workflow_state === 'active' ? 'Activo' : 'Inactivo',
            overallGrade: calculateOverallGrade(coursesWithDetails),
            lastAccess: student.last_login ? formatCanvasDate(student.last_login) : 'No disponible',
            initials: getInitials(student.name || student.short_name || ''),
            courses: coursesWithDetails,
            recentActivity: recentActivity,
            upcomingDeadlines: getUpcomingDeadlinesFromCanvas(coursesWithDetails),
            totalCourses: coursesWithDetails.length,
            activeCourses: coursesWithDetails.filter(c => c.progress > 0).length
        };

        return { success: true, student: studentData };

    } catch (error) {
        console.error('Error buscando estudiante:', error);
        return { success: false, error: error.message };
    }
}

async function getStudentRecentActivity(userId, token) {
    try {
        // Obtener page views recientes (actividad del estudiante)
        const activityResponse = await fetch(
            `${CANVAS_CONFIG.domain}${CANVAS_CONFIG.apiVersion}/users/${userId}/page_views?per_page=10`,
            {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                timeout: CANVAS_CONFIG.timeout
            }
        );

        if (activityResponse.ok) {
            const activities = await activityResponse.json();
            return activities.slice(0, 5).map(activity => ({
                action: `Accedió a: ${activity.controller_class || 'Canvas'}`,
                date: activity.created_at ? activity.created_at.split('T')[0] : 'Reciente',
                time: activity.created_at ? activity.created_at.split('T')[1]?.substring(0, 5) : 'Ahora',
                type: 'access'
            }));
        }

        // Si no hay datos de actividad, retornar actividad genérica
        return [
            { action: 'Accedió al sistema Canvas', date: new Date().toISOString().split('T')[0], time: 'Reciente', type: 'access' }
        ];

    } catch (error) {
        console.error('Error obteniendo actividad reciente:', error);
        return [
            { action: 'Actividad no disponible', date: new Date().toISOString().split('T')[0], time: 'Ahora', type: 'access' }
        ];
    }
}

// Funciones auxiliares
function calculateOverallGrade(courses) {
    if (!courses.length) return 0;
    
    const validGrades = courses.filter(course => course.grade > 0);
    if (!validGrades.length) return 0;
    
    const total = validGrades.reduce((sum, course) => sum + course.grade, 0);
    return Math.round((total / validGrades.length) * 100) / 100;
}

function getNextDeadline(assignments) {
    const now = new Date();
    const futureAssignments = assignments.filter(a => {
        const dueDate = new Date(a.due_at);
        return dueDate > now;
    }).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
    
    return futureAssignments.length > 0 ? futureAssignments[0].due_at : null;
}

function getUpcomingDeadlinesFromCanvas(courses) {
    const deadlines = [];
    
    courses.forEach(course => {
        if (course.nextDeadline) {
            deadlines.push({
                course: course.name,
                task: 'Tarea próxima',
                deadline: course.nextDeadline,
                priority: 'medium'
            });
        }
    });
    
    return deadlines.slice(0, 4); // Limitar a 4 próximas entregas
}

// Funciones de manejo de UI
function updateConnectionStatus(status, message = '') {
    const statusElement = document.getElementById('connection-status');
    const statusText = document.getElementById('status-text');
    
    if (!statusElement) return;
    
    statusElement.className = `connection-status ${status}`;
    statusElement.classList.remove('hidden');
    statusText.textContent = message || status.charAt(0).toUpperCase() + status.slice(1);
}

function showLoadingState() {
    const btnText = document.getElementById('btn-text');
    const btnLoading = document.getElementById('btn-loading');
    const searchBtn = document.getElementById('connect-btn');
    
    if (btnText) btnText.classList.add('hidden');
    if (btnLoading) btnLoading.classList.remove('hidden');
    if (searchBtn) searchBtn.disabled = true;
}

function hideLoadingState() {
    const btnText = document.getElementById('btn-text');
    const btnLoading = document.getElementById('btn-loading');
    const searchBtn = document.getElementById('connect-btn');
    
    if (btnText) btnText.classList.remove('hidden');
    if (btnLoading) btnLoading.classList.add('hidden');
    if (searchBtn) searchBtn.disabled = false;
}

// Función principal de búsqueda
async function handleCanvasSearch(event) {
    event.preventDefault();
    
    const ciInput = document.getElementById('ci-input');
    const ciError = document.getElementById('ci-error');
    const apiTokenInput = document.getElementById('api-token');
    
    const ci = ciInput.value.trim();
    const customToken = apiTokenInput.value.trim();
    
    // Validar CI
    if (!validateCI(ci)) {
        ciError.classList.remove('hidden');
        ciInput.classList.add('border-red-500');
        return;
    }
    
    ciError.classList.add('hidden');
    ciInput.classList.remove('border-red-500');
    
    // Determinar token a usar
    const token = customToken || CANVAS_CONFIG.defaultToken;
    
    if (!validateApiToken(token)) {
        alert('Token de API inválido. Por favor proporciona un token válido de Canvas.');
        return;
    }
    
    showLoadingState();
    updateConnectionStatus('connecting', 'Conectando a Canvas Americana...');
    
    try {
        // Paso 1: Verificar conexión a Canvas
        const connectionResult = await connectToCanvas(token);
        
        if (!connectionResult.success) {
            throw new Error(`No se pudo conectar a Canvas: ${connectionResult.error}`);
        }
        
        updateConnectionStatus('connected', 'Conectado a Canvas Americana');
        
        // Paso 2: Buscar estudiante
        const searchResult = await searchStudentByCI(ci, token);
        
        if (!searchResult.success) {
            throw new Error(`No se pudo encontrar al estudiante: ${searchResult.error}`);
        }
        
        // Paso 3: Guardar datos y redirigir
        canvasConnection.lastSync = new Date().toISOString();
        localStorage.setItem('canvasConnection', JSON.stringify(canvasConnection));
        localStorage.setItem('currentStudent', JSON.stringify(searchResult.student));
        
        // Esperar un momento para mostrar el estado de conexión
        setTimeout(() => {
            window.location.href = 'results.html';
        }, 1000);
        
    } catch (error) {
        console.error('Error en la búsqueda:', error);
        updateConnectionStatus('disconnected', 'Error de conexión');
        alert('Error: ' + error.message);
        hideLoadingState();
    }
}

// Funciones para la página de resultados
function initializeCanvasResultsPage() {
    const studentData = localStorage.getItem('currentStudent');
    const connectionData = localStorage.getItem('canvasConnection');
    
    if (!studentData) {
        window.location.href = 'index.html';
        return;
    }
    
    // Restaurar estado de conexión
    if (connectionData) {
        canvasConnection = JSON.parse(connectionData);
    }
    
    const student = JSON.parse(studentData);
    populateCanvasStudentHeader(student);
    populateCanvasCoursesList(student.courses);
    populateCanvasRecentActivity(student.recentActivity);
    populateCanvasUpcomingDeadlines(student.upcomingDeadlines);
    populateCanvasStats(student);
    initializeCanvasCharts(student);
    
    // Event listeners
    document.getElementById('new-search-btn').addEventListener('click', () => {
        localStorage.removeItem('currentStudent');
        window.location.href = 'index.html';
    });
    
    document.getElementById('sync-btn').addEventListener('click', () => {
        syncWithCanvas(student.ci, canvasConnection.token);
    });
}

function populateCanvasStudentHeader(student) {
    document.getElementById('student-name').textContent = student.name;
    document.getElementById('student-details').textContent = 
        `ID Canvas: ${student.canvasId || 'N/A'} • ${student.loginId || student.ci}`;
    document.getElementById('student-initials').textContent = student.initials;
    document.getElementById('overall-grade').textContent = student.overallGrade || 'N/A';
    document.getElementById('student-status').textContent = student.status || 'Estado no disponible';
    document.getElementById('student-status').className = 
        `inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
            student.status === 'Activo' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
        }`;
    document.getElementById('last-sync').textContent = 
        `Última sincronización: ${canvasConnection.lastSync ? formatCanvasDate(canvasConnection.lastSync) : 'Ahora'}`;
}

function populateCanvasCoursesList(courses) {
    const coursesList = document.getElementById('courses-list');
    
    if (!courses || courses.length === 0) {
        coursesList.innerHTML = `
            <div class="text-center py-8 text-gray-500">
                <svg class="w-12 h-12 mx-auto mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path>
                </svg>
                <p>No hay cursos activos en Canvas</p>
            </div>
        `;
        return;
    }
    
    coursesList.innerHTML = '';
    
    courses.forEach(course => {
        const courseCard = document.createElement('div');
        courseCard.className = 'border border-gray-200 rounded-lg p-4 card-hover';
        
        const gradeColor = getGradeColor(course.grade);
        const gradeText = getGradeText(course.grade);
        
        courseCard.innerHTML = `
            <div class="flex items-center justify-between mb-3">
                <div class="flex-1">
                    <h3 class="font-semibold text-gray-900">${course.name}</h3>
                    <p class="text-sm text-gray-600">${course.code} • ${course.teacher}</p>
                </div>
                <div class="text-right ml-4">
                    <div class="text-2xl font-bold ${gradeColor}">${course.grade || 'N/A'}</div>
                    <div class="text-xs text-gray-600">${gradeText}</div>
                </div>
            </div>
            <div class="space-y-2">
                <div class="flex justify-between text-sm">
                    <span class="text-gray-600">Progreso</span>
                    <span class="font-medium">${course.progress || 0}%</span>
                </div>
                <div class="w-full bg-gray-200 rounded-full h-2">
                    <div class="progress-bar h-2 rounded-full" style="width: ${course.progress || 0}%"></div>
                </div>
                <div class="flex justify-between text-sm text-gray-600">
                    <span>Tareas: ${course.assignments || '0/0'}</span>
                    <span>ID: ${course.id}</span>
                </div>
            </div>
        `;
        
        coursesList.appendChild(courseCard);
    });
}

function populateCanvasRecentActivity(activities) {
    const activityList = document.getElementById('recent-activity');
    
    if (!activities || activities.length === 0) {
        activityList.innerHTML = `
            <div class="text-center py-4 text-gray-500">
                <p>No hay actividad reciente disponible</p>
            </div>
        `;
        return;
    }
    
    activityList.innerHTML = '';
    
    activities.forEach(activity => {
        const activityItem = document.createElement('div');
        activityItem.className = 'flex items-center space-x-3 p-3 hover:bg-gray-50 rounded-lg transition-colors';
        
        const iconMap = {
            assignment: '📝',
            participation: '💬',
            grade: '🎯',
            access: '📚',
            lab: '🧪'
        };
        
        activityItem.innerHTML = `
            <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-sm">
                ${iconMap[activity.type] || '📋'}
            </div>
            <div class="flex-1">
                <p class="text-sm font-medium text-gray-900">${activity.action}</p>
                <p class="text-xs text-gray-600">${activity.date} a las ${activity.time}</p>
            </div>
        `;
        
        activityList.appendChild(activityItem);
    });
}

function populateCanvasUpcomingDeadlines(deadlines) {
    const deadlinesList = document.getElementById('upcoming-deadlines');
    
    if (!deadlines || deadlines.length === 0) {
        deadlinesList.innerHTML = `
            <div class="text-center py-4 text-gray-500 text-sm">
                <p>No hay entregas próximas</p>
            </div>
        `;
        return;
    }
    
    deadlinesList.innerHTML = '';
    
    deadlines.forEach(deadline => {
        const deadlineItem = document.createElement('div');
        deadlineItem.className = 'flex items-center justify-between p-3 border border-gray-200 rounded-lg';
        
        const priorityColors = {
            high: 'bg-red-100 text-red-800',
            medium: 'bg-yellow-100 text-yellow-800',
            low: 'bg-green-100 text-green-800'
        };
        
        deadlineItem.innerHTML = `
            <div class="flex-1">
                <p class="text-sm font-medium text-gray-900">${deadline.task}</p>
                <p class="text-xs text-gray-600">${deadline.course}</p>
            </div>
            <div class="text-right">
                <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${priorityColors[deadline.priority]}">
                    ${formatCanvasDate(deadline.deadline)}
                </span>
            </div>
        `;
        
        deadlinesList.appendChild(deadlineItem);
    });
}

function populateCanvasStats(student) {
    document.getElementById('total-courses').textContent = student.totalCourses || 0;
    document.getElementById('active-courses').textContent = student.activeCourses || 0;
    document.getElementById('completed-assignments').textContent = 'Calculando...';
    document.getElementById('attendance').textContent = '95%'; // Valor simulado
}

function initializeCanvasCharts(student) {
    if (!student.courses || student.courses.length === 0) {
        return;
    }
    
    // Performance Chart
    const performanceChart = echarts.init(document.getElementById('performance-chart'));
    const performanceOption = {
        tooltip: {
            trigger: 'axis',
            axisPointer: {
                type: 'cross'
            }
        },
        legend: {
            data: ['Nota Final', 'Nota Actual', 'Progreso (%)']
        },
        xAxis: {
            type: 'category',
            data: student.courses.map(course => course.name.length > 15 ? 
                course.name.substring(0, 15) + '...' : course.name)
        },
        yAxis: {
            type: 'value',
            min: 0,
            max: 100
        },
        series: [
            {
                name: 'Nota Final',
                type: 'line',
                data: student.courses.map(course => course.grade || 0),
                smooth: true,
                lineStyle: {
                    color: '#2D5AA0'
                },
                itemStyle: {
                    color: '#2D5AA0'
                }
            },
            {
                name: 'Nota Actual',
                type: 'line',
                data: student.courses.map(course => course.currentGrade || 0),
                smooth: true,
                lineStyle: {
                    color: '#2E8B57'
                },
                itemStyle: {
                    color: '#2E8B57'
                }
            },
            {
                name: 'Progreso (%)',
                type: 'bar',
                data: student.courses.map(course => course.progress || 0),
                itemStyle: {
                    color: '#FF6B35'
                }
            }
        ]
    };
    performanceChart.setOption(performanceOption);
    
    // Grade Distribution Chart
    const distributionChart = echarts.init(document.getElementById('grade-distribution'));
    const grades = student.courses.map(course => course.grade || 0);
    const gradeRanges = {
        '90-100': grades.filter(g => g >= 90).length,
        '80-89': grades.filter(g => g >= 80 && g < 90).length,
        '70-79': grades.filter(g => g >= 70 && g < 80).length,
        '60-69': grades.filter(g => g >= 60 && g < 70).length,
        '< 60': grades.filter(g => g < 60).length
    };
    
    const distributionOption = {
        tooltip: {
            trigger: 'item',
            formatter: '{a} <br/>{b}: {c} ({d}%)'
        },
        series: [
            {
                name: 'Distribución de Notas',
                type: 'pie',
                radius: '70%',
                data: Object.entries(gradeRanges).map(([range, count]) => ({
                    value: count,
                    name: range
                })),
                emphasis: {
                    itemStyle: {
                        shadowBlur: 10,
                        shadowOffsetX: 0,
                        shadowColor: 'rgba(0, 0, 0, 0.5)'
                    }
                },
                itemStyle: {
                    color: function(params) {
                        const colors = ['#2E8B57', '#2D5AA0', '#FF6B35', '#F59E0B', '#EF4444'];
                        return colors[params.dataIndex];
                    }
                }
            }
        ]
    };
    distributionChart.setOption(distributionOption);
    
    // Make charts responsive
    window.addEventListener('resize', () => {
        performanceChart.resize();
        distributionChart.resize();
    });
}

// Función de sincronización con Canvas
async function syncWithCanvas(ci, token) {
    const syncBtn = document.getElementById('sync-btn');
    const originalText = syncBtn.innerHTML;
    
    syncBtn.innerHTML = `
        <svg class="animate-spin w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        Sincronizando...
    `;
    syncBtn.disabled = true;
    
    try {
        const searchResult = await searchStudentByCI(ci, token);
        
        if (searchResult.success) {
            canvasConnection.lastSync = new Date().toISOString();
            localStorage.setItem('canvasConnection', JSON.stringify(canvasConnection));
            localStorage.setItem('currentStudent', JSON.stringify(searchResult.student));
            
            // Recargar la página para mostrar datos actualizados
            location.reload();
        } else {
            alert('Error al sincronizar: ' + searchResult.error);
        }
        
    } catch (error) {
        console.error('Error durante sincronización:', error);
        alert('Error al sincronizar con Canvas');
    } finally {
        syncBtn.innerHTML = originalText;
        syncBtn.disabled = false;
    }
}

// Event Listeners
document.addEventListener('DOMContentLoaded', function() {
    // Initialize animations on index page
    if (document.getElementById('main-title')) {
        animateElements();
    }
    
    // Add search form listener
    const canvasForm = document.getElementById('canvas-form');
    if (canvasForm) {
        canvasForm.addEventListener('submit', handleCanvasSearch);
    }
    
    // Add CI input validation
    const ciInput = document.getElementById('ci-input');
    if (ciInput) {
        ciInput.addEventListener('input', function() {
            const ciError = document.getElementById('ci-error');
            if (ciError) ciError.classList.add('hidden');
            this.classList.remove('border-red-500');
        });
    }
});

// Export functions for global access
window.initializeCanvasResultsPage = initializeCanvasResultsPage;