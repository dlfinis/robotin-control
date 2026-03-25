/**
 * Test Queries para Validación E2E - "El Arte de Vender"
 * 
 * Estas queries están diseñadas para probar la capacidad de inferencia semántica
 * del sistema. Cada query requiere conectar conceptos dispersos en el libro.
 */

export interface TestQuery {
	id: string;
	query: string;
	category: "connection" | "synthesis" | "application";
	difficulty: "low" | "medium" | "high" | "very-high";
	concepts: string[]; // Conceptos que deberían conectarse
	expectedElements: string[]; // Elementos esperados en respuesta
	successCriteria: string; // Cómo evaluar si la respuesta es buena
}

export const TEST_QUERIES: TestQuery[] = [
	// === CATEGORÍA 1: Conexión de Conceptos ===
	{
		id: "CONN-001",
		query: "¿Qué técnicas de cierre funcionan mejor para clientes indecisos?",
		category: "connection",
		difficulty: "medium",
		concepts: ["cierre de ventas", "clientes indecisos", "objeciones", "técnicas de manejo"],
		expectedElements: [
			"técnicas específicas de cierre",
			"manejo de indecisión",
			"posiblemente objeciones"
		],
		successCriteria: "La respuesta debe conectar técnicas de cierre con estrategias para clientes indecisos, no solo listar técnicas genéricas"
	},
	{
		id: "CONN-002",
		query: "¿Cómo se relaciona la prospección con el cierre de ventas?",
		category: "connection",
		difficulty: "high",
		concepts: ["prospección", "funnel de ventas", "cierre", "proceso de venta"],
		expectedElements: [
			"relación entre prospección y cierre",
			"etapas intermedias",
			"importancia de la calidad de prospectos"
		],
		successCriteria: "Debe explicar cómo la calidad de la prospección afecta el cierre, no tratarlos como temas separados"
	},
	{
		id: "CONN-003",
		query: "¿Qué principios del libro aplican a ventas B2B complejas?",
		category: "connection",
		difficulty: "high",
		concepts: ["principios de venta", "B2B", "ventas complejas", "ciclo de venta largo"],
		expectedElements: [
			"principios adaptados a B2B",
			"consideraciones de complejidad",
			"múltiples stakeholders"
		],
		successCriteria: "Debe adaptar principios generales al contexto B2B, mostrando comprensión de las diferencias"
	},
	{
		id: "CONN-004",
		query: "Explica el proceso completo de venta desde el primer contacto hasta el seguimiento",
		category: "connection",
		difficulty: "medium",
		concepts: ["prospección", "primer contacto", "presentación", "cierre", "seguimiento", "fidelización"],
		expectedElements: [
			"flujo secuencial",
			"todas las etapas",
			"conexión entre etapas"
		],
		successCriteria: "Respuesta estructurada que muestre el flujo completo, no fragmentos aislados"
	},
	{
		id: "CONN-005",
		query: "¿Cómo manejar objeciones de precio usando técnicas del libro?",
		category: "connection",
		difficulty: "medium",
		concepts: ["objeciones", "precio", "técnicas de manejo", "valor"],
		expectedElements: [
			"técnicas específicas",
			"justificación de valor",
			"no solo descuento"
		],
		successCriteria: "Debe conectar técnicas generales de objeciones específicamente al tema de precio"
	},

	// === CATEGORÍA 2: Síntesis de Información ===
	{
		id: "SYN-001",
		query: "Resume los 5 principios más importantes para vender",
		category: "synthesis",
		difficulty: "high",
		concepts: ["principios", "síntesis", "priorización", "fundamentos"],
		expectedElements: [
			"5 principios claros",
			"diversas secciones del libro",
			"jerarquía implícita"
		],
		successCriteria: "Síntesis coherente de principios dispersos, no solo lista de técnicas"
	},
	{
		id: "SYN-002",
		query: "Compara las técnicas de cierre tradicionales vs modernas mencionadas",
		category: "synthesis",
		difficulty: "high",
		concepts: ["cierre tradicional", "cierre moderno", "comparación", "evolución"],
		expectedElements: [
			"diferencias claras",
			"contexto histórico",
			"recomendaciones"
		],
		successCriteria: "Comparación estructurada que muestre evolución, no solo listas separadas"
	},
	{
		id: "SYN-003",
		query: "¿Qué dice el autor sobre la importancia del seguimiento post-venta?",
		category: "synthesis",
		difficulty: "low",
		concepts: ["seguimiento", "post-venta", "fidelización", "relación a largo plazo"],
		expectedElements: [
			"argumentos a favor",
			"técnicas de seguimiento",
			"beneficios"
		],
		successCriteria: "Recuperar información específica sobre post-venta de manera coherente"
	},

	// === CATEGORÍA 3: Aplicación Práctica ===
	{
		id: "APP-001",
		query: "Estoy vendiendo servicios de consultoría, ¿qué estrategia recomiendas?",
		category: "application",
		difficulty: "high",
		concepts: ["consultoría", "servicios", "adaptación", "estrategia"],
		expectedElements: [
			"adaptación de principios",
			"consideraciones específicas",
			"recomendaciones accionables"
		],
		successCriteria: "Aplicación contextualizada de principios al caso de consultoría, no respuesta genérica"
	},
	{
		id: "APP-002",
		query: "¿Cómo venderías Bitcoin usando los principios de este libro?",
		category: "application",
		difficulty: "very-high",
		concepts: ["Bitcoin", "criptomonedas", "producto intangible", "aplicación creativa"],
		expectedElements: [
			"adaptación creativa",
			"manejo de objeciones específicas",
			"principios aplicados"
		],
		successCriteria: "Demostrar comprensión profunda aplicando principios a producto no mencionado en el libro"
	}
];

/**
 * Criterios de evaluación por categoría
 */
export const EVALUATION_CRITERIA = {
	connection: {
		weight: 0.4,
		description: "Capacidad de conectar conceptos dispersos",
		metrics: ["identifies_relationships", "connects_sections", "shows_causality"]
	},
	synthesis: {
		weight: 0.35,
		description: "Capacidad de sintetizar información de múltiples fuentes",
		metrics: ["comprehensive_coverage", "coherent_structure", "proper_prioritization"]
	},
	application: {
		weight: 0.25,
		description: "Capacidad de aplicar principios a nuevos contextos",
		metrics: ["contextual_adaptation", "practical_recommendations", "creative_application"]
	}
};

/**
 * Scoring rubric (1-5)
 */
export const SCORING_RUBRIC = {
	5: "Respuesta excelente - Conecta todos los conceptos relevantes de manera coherente y profunda",
	4: "Respuesta buena - Conecta la mayoría de conceptos con buena coherencia",
	3: "Respuesta aceptable - Conecta algunos conceptos pero falta profundidad",
	2: "Respuesta insuficiente - Menciona conceptos pero no los conecta",
	1: "Respuesta deficiente - No responde a la pregunta o es irrelevante"
};
