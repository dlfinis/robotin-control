/**
 * Test Queries para Validación E2E - "Fundamentos de Inversiones" (Gitman & Joehnk)
 * 
 * Estas queries están diseñadas para probar la capacidad de inferencia semántica
 * del sistema con un documento extenso (724 páginas) sobre inversiones.
 */

export interface TestQuery {
	id: string;
	query: string;
	category: "connection" | "synthesis" | "application" | "analysis";
	difficulty: "low" | "medium" | "high" | "very-high";
	concepts: string[];
	expectedElements: string[];
	successCriteria: string;
}

export const TEST_QUERIES_INVERSIONES: TestQuery[] = [
	// === CATEGORÍA 1: Conexión de Conceptos ===
	{
		id: "CONN-001",
		query: "¿Cómo se relaciona el riesgo con el retorno esperado en una cartera de inversiones?",
		category: "connection",
		difficulty: "medium",
		concepts: ["riesgo", "retorno esperado", "cartera", "trade-off", "diversificación"],
		expectedElements: [
			"relación riesgo-retorno",
			"principio fundamental",
			"diversificación"
		],
		successCriteria: "Debe explicar la relación directa entre riesgo y retorno, no tratarlos como conceptos separados"
	},
	{
		id: "CONN-002",
		query: "¿Qué relación existe entre el análisis técnico y el análisis fundamental?",
		category: "connection",
		difficulty: "high",
		concepts: ["análisis técnico", "análisis fundamental", "precio", "valor", "timing"],
		expectedElements: [
			"diferencias y similitudes",
			"complementariedad",
			"enfoques distintos"
		],
		successCriteria: "Debe conectar ambos tipos de análisis mostrando cómo se complementan, no solo listar diferencias"
	},
	{
		id: "CONN-003",
		query: "¿Cómo influyen las tasas de interés en el valor de los bonos?",
		category: "connection",
		difficulty: "high",
		concepts: ["tasas de interés", "bonos", "valor", "precio", "renta fija"],
		expectedElements: [
			"relación inversa",
			"sensibilidad",
			"duración"
		],
		successCriteria: "Debe explicar la relación inversa y sus implicaciones, no solo mencionar que existe"
	},
	{
		id: "CONN-004",
		query: "Explica el proceso completo de construcción de una cartera desde la definición de objetivos hasta el rebalanceo",
		category: "connection",
		difficulty: "medium",
		concepts: ["objetivos", "asignación de activos", "selección", "monitoreo", "rebalanceo"],
		expectedElements: [
			"flujo secuencial",
			"todas las etapas",
			"conexión entre pasos"
		],
		successCriteria: "Respuesta estructurada que muestre el proceso completo de gestión de cartera"
	},
	{
		id: "CONN-005",
		query: "¿Cómo se relacionan los estados financieros con la valoración de acciones?",
		category: "connection",
		difficulty: "medium",
		concepts: ["estados financieros", "valoración", "acciones", "ratios", "fundamentales"],
		expectedElements: [
			"indicadores clave",
			"métodos de valoración",
			"análisis de ratios"
		],
		successCriteria: "Debe conectar información contable con técnicas de valoración"
	},

	// === CATEGORÍA 2: Síntesis de Información ===
	{
		id: "SYN-001",
		query: "Resume las 5 estrategias de inversión más importantes mencionadas en el libro",
		category: "synthesis",
		difficulty: "high",
		concepts: ["estrategias", "inversión", "síntesis", "enfoques", "metodologías"],
		expectedElements: [
			"5 estrategias claras",
			"descripción de cada una",
			"cuándo aplicarlas"
		],
		successCriteria: "Síntesis coherente de estrategias de diferentes capítulos"
	},
	{
		id: "SYN-002",
		query: "Compara los diferentes tipos de fondos de inversión y sus características",
		category: "synthesis",
		difficulty: "medium",
		concepts: ["fondos", "inversión", "tipos", "comparación", "características"],
		expectedElements: [
			"tipos de fondos",
			"diferencias",
			"ventajas y desventajas"
		],
		successCriteria: "Comparación estructurada mostrando diferencias claras"
	},
	{
		id: "SYN-003",
		query: "¿Qué dice el autor sobre la importancia de la diversificación en la gestión de riesgo?",
		category: "synthesis",
		difficulty: "medium",
		concepts: ["diversificación", "riesgo", "gestión", "cartera", "correlación"],
		expectedElements: [
			"argumentos a favor",
			"tipos de diversificación",
			"beneficios"
		],
		successCriteria: "Síntesis de los argumentos sobre diversificación"
	},

	// === CATEGORÍA 3: Análisis y Aplicación ===
	{
		id: "APP-001",
		query: "Tengo $50,000 para invertir a 5 años con moderado tolerancia al riesgo. ¿Qué estrategia recomiendas según el libro?",
		category: "application",
		difficulty: "high",
		concepts: ["asignación", "horizonte temporal", "riesgo", "estrategia", "recomendación"],
		expectedElements: [
			"asignación específica",
			"justificación",
			"consideraciones de riesgo"
		],
		successCriteria: "Recomendación contextualizada al perfil del inversionista"
	},
	{
		id: "APP-002",
		query: "¿Cómo aplicarías el modelo CAPM para evaluar si una acción está sobrevalorada o infravalorada?",
		category: "application",
		difficulty: "very-high",
		concepts: ["CAPM", "valoración", "beta", "rendimiento esperado", "alpha"],
		expectedElements: [
			"explicación del modelo",
			"pasos prácticos",
			"interpretación"
		],
		successCriteria: "Aplicación práctica del CAPM con pasos claros"
	},

	// === CATEGORÍA 4: Análisis Crítico ===
	{
		id: "ANA-001",
		query: "¿Cuáles son las limitaciones del análisis técnico según el enfoque del libro?",
		category: "analysis",
		difficulty: "high",
		concepts: ["análisis técnico", "limitaciones", "crítica", "eficiencia de mercado"],
		expectedElements: [
			"limitaciones específicas",
			"crítica fundamentada",
			"alternativas"
		],
		successCriteria: "Análisis crítico con fundamentos del libro"
	}
];

export const EVALUATION_CRITERIA = {
	connection: {
		weight: 0.35,
		description: "Capacidad de conectar conceptos dispersos en 724 páginas",
		metrics: ["identifies_relationships", "connects_sections", "shows_causality"]
	},
	synthesis: {
		weight: 0.30,
		description: "Capacidad de sintetizar información de múltiples capítulos",
		metrics: ["comprehensive_coverage", "coherent_structure", "proper_prioritization"]
	},
	application: {
		weight: 0.25,
		description: "Capacidad de aplicar principios a casos prácticos",
		metrics: ["contextual_adaptation", "practical_recommendations", "appropriate_allocation"]
	},
	analysis: {
		weight: 0.10,
		description: "Capacidad de análisis crítico",
		metrics: ["critical_thinking", "balanced_view", "evidence_based"]
	}
};

export const SCORING_RUBRIC = {
	5: "Respuesta excelente - Conecta conceptos de múltiples capítulos con profundidad",
	4: "Respuesta buena - Conecta conceptos principales con buena coherencia",
	3: "Respuesta aceptable - Menciona conceptos relevantes pero conexiones superficiales",
	2: "Respuesta insuficiente - Menciona conceptos aislados sin conectar",
	1: "Respuesta deficiente - No responde adecuadamente o es irrelevante"
};
