# Evaluación de riesgos

Cada riesgo documenta causa, evento y consecuencia. Probabilidad: 1 muy baja, 2 baja, 3 media, 4 alta, 5 muy alta. Impacto: 1 insignificante, 2 menor, 3 moderado, 4 mayor, 5 crítico. El producto P × I es ordinal. No se suman puntuaciones para calcular pérdidas ni se convierten niveles en porcentajes.

Inherente: antes de considerar controles. Residual: evaluación documentada tras considerar controles. Objetivo: evaluación pretendida mediante acciones adicionales. Cada registro conserva tipo, valores, justificación, evidencia textual, controles considerados, evaluador y fecha. La evaluación más reciente de cada tipo determina el valor visible. La matriz utiliza solo riesgos activos y tiene 25 combinaciones; seleccionar una celda filtra exactamente esos riesgos.

## Ciclo de vida

- Identificado → En evaluación o Archivado.
- En evaluación → Evaluado o Archivado.
- Evaluado → En tratamiento, En seguimiento, Aceptado, Materializado o Archivado.
- En tratamiento → En seguimiento, Aceptado o Materializado.
- En seguimiento → En evaluación, En tratamiento, Aceptado, Materializado o Cerrado.
- Aceptado → En evaluación, Materializado o Cerrado.
- Materializado → Cerrado.
- Cerrado → Archivado o En evaluación.
- Archivado → En evaluación.

La transición requiere justificación. Evaluar, tratar, seguir, aceptar o cerrar requiere evaluación residual. La aceptación exige rol autorizado. Materializar utiliza una operación específica que crea incidencia sin eliminar el riesgo. Cerrar requiere acciones completadas y una revisión de cierre posterior a la última evaluación residual. Completar acciones no cierra automáticamente el riesgo. La edición usa una versión para detectar modificaciones concurrentes.

## Indicadores

| Indicador | Definición |
| --- | --- |
| Riesgos activos | Riesgos cuyo estado no es Materializado, Cerrado o Archivado |
| Riesgos críticos | Activos cuya última evaluación residual supera el umbral alto |
| Eficacia de controles | Efectivos / controles con última evaluación distinta de No evaluado × 100 |
| Cobertura de evaluación | Controles evaluados / controles registrados × 100 |
| Implantación | Controles implementados / controles registrados × 100 |
| Activos y servicios | Elementos registrados en el catálogo, sin inferir telemetría |
| Evolución de exposición | Número de riesgos de cualquier estado con última evaluación residual alta/crítica a fin de cada mes |
| Distribución | Cantidades mutuamente excluyentes de riesgos activos por nivel residual |

Sin denominador no se muestra un porcentaje de eficacia. Sin evaluación, no se inventa una puntuación. Las gráficas no incluyen comparaciones temporales de estado cuando no hay un historial de transiciones suficiente. Los umbrales configurables se aplican a la clasificación actual; los valores de las evaluaciones se conservan.

Las alertas proceden de riesgos críticos, incrementos respecto de la evaluación anterior, revisiones pendientes, acciones vencidas, controles inefectivos/sin revisar e incidencias abiertas. Se calculan al consultar el estado; no existe un planificador en segundo plano ni correo. Reconocer una alerta afecta a la preferencia del usuario, no resuelve el riesgo.
