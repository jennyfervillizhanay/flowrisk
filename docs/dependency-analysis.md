# Dependencias y escenarios

La dirección A → B significa «B depende de A». La indisponibilidad hipotética de A puede propagarse siguiendo sus conexiones salientes activas. No significa que B vaya a fallar inevitablemente.

BFS utiliza un conjunto de visitados y una cola para devolver cada elemento alcanzable una vez, con distancia mínima y un camino representativo. El origen no se incluye como afectado. Complejidad de esta implementación: el filtrado de relaciones en cada iteración produce O(V × E) en el peor caso; se prioriza legibilidad para el volumen local. Para grafos mayores debe indexarse la adyacencia y alcanzar O(V + E). No se enumeran todos los caminos posibles ni se calcula una probabilidad de contagio.

DFS utiliza nodos activos y completados para identificar ciclos. Una relación temporal que introduce un ciclo temporal se rechaza; las reciprocidades técnicas pueden existir y se notifican. Un ciclo no equivale por sí mismo a un error en un sistema operativo. Las posiciones se guardan por activo y espacio, no por usuario.

Un escenario guarda hipótesis, nodo de origen, niveles P/I alternativos, elementos alcanzables, riesgos vinculados, exposición base de la última evaluación residual y alternativa P × I. Se aplica una misma hipótesis ordinal a todos los riesgos vinculados al origen o a nodos alcanzables. Las limitaciones se conservan junto al resultado. Los registros operativos no se modifican. No se agregan los cambios ordinales como pérdidas económicas.
