const en = {
  storm: 'Storm', trace: 'Trace', sheet: 'Sheet', other: 'Español', drawMine: 'Draw mine', sample: 'Sample patio',
  rain: 'Rain', light: 'Light 8', heavy: 'Heavy 30', preset: '63', custom: 'Custom', rateUnit: 'mm/h', minutes: 'Minutes',
  again: 'Pour again', stop: 'Stop rain', cover: 'Drop leaves on drain', wipe: 'Wipe leaves', sill: 'sill', slope: 'Floor',
  asMeasured: 'As measured', recut: 'Recut to drain', fall: 'Fall', door: 'Door', drain: 'Drain', speed: 'Clock speed',
  clock: 'Storm clock', litres: 'litres of rain', inDrain: 'down the drain', standing: 'standing', indoors: 'over sills',
  spare: 'mm below sill', atSill: 'Water at the sill', pouring: 'Pouring…', time: 'Time',
  covered: 'Leaves are on the drain. Drag across them.', raining: 'Raining {rate} mm/h on {area} m²: {flow} litres every minute.',
  stopped: 'Rain stopped. Draining.', chalked: 'Chalk marks the puddles of this pour.', noGl: 'This browser has no WebGL2, so the patio is drawn flat.',
  heightsNote: 'Heights drawn ×{n}. Between measured points they are estimated.',
  outline: 'Outline', length: 'Length', doors: 'Doors', walls: 'Edges', heights: 'Heights', rectangle: 'Make rectangle', width: 'Width m', depth: 'Depth m',
  close: 'Close shape', undo: 'Undo', clear: 'Start over', pour: 'Pour the storm', save: 'Save', remove: 'Remove', tile: 'Tile', cement: 'Cement', surface: 'Surface',
  hintOutline: 'Tap each corner. Tap the first corner again to close. One square is 1 m.',
  hintLength: 'Tap one side and type its real length.', hintDrain: 'Tap where the drain is.',
  hintDoors: 'Tap a side to add a door. Tap a door to edit it.', hintWalls: 'Tap a side to switch between wall and open edge.',
  hintHeights: 'Tap a spot and type the distance from the floor up to the water line. Bigger means lower.',
  needOutline: 'Draw the outline first.', needDrain: 'Place the drain, or open one edge.', needHeights: 'Enter at least three heights.',
  sideLength: 'Side length, m', reading: 'Floor to water line, mm', doorWidth: 'Door width, m', sillHeight: 'Sill above floor, mm',
  guide: 'How to measure with a clear hose', guide1: 'Fill a clear hose with water, no bubbles.', guide2: 'Tape one end to a wall and mark its water line. Carry the other end to each spot.',
  guide3: 'Water levels itself. Measure from the floor up to the water line.',
  sheetTitle: 'Patio drainage sheet', before: 'Before', after: 'After', print: 'Print or save as PDF', working: 'Pouring both storms…',
  proposed: 'proposed slope {n}% to the drain', asNow: 'your changes', drainClear: 'drain clear', point: 'Point', measured: 'Measured mm', target: 'Proposed mm', change: 'Change mm',
  addScreed: 'fill', cut: 'cut', none: 'keep', ponded: 'Ponded area', standingL: 'Water left standing', reached: 'reached at',
  area: 'Area', stormLine: '{rate} mm/h for {min} minutes', tight: 'Door {door}: this slope does not fit under the sill. It is {mm} mm short.',
  highLow: 'Low point: the drain. High point: {point}, {mm} mm above it over {m} m.', limited: 'Fall held to {n}% so the floor stays 10 mm under door {door}.', aboveSill: 'This fall puts the floor too close to the sill of door {door}.',
  legend: 'Blue shows standing water 90 s after the rain. The white line is the chalk outline at 2 mm deep.',
  asIs: 'As it is, leaves on drain', leavesOn: 'leaves on drain', spareSill: 'stays dry, {mm} mm to spare', badShape: 'Those sides cross or enclose almost nothing. Tap the corners again, going round the edge.',
  flat: 'A {n}% fall is flatter than the 1.25% (1 in 80) usually asked of outdoor tile.', lift: 'For 1.25%, raise the sill of door {door} by {mm} mm, or move the drain nearer to it.', flatShort: '{n} mm/m is flatter than the usual 12.5 for outdoor tile.',
  limitsTitle: 'Limits of this estimate',
  limits: 'This shows a likely pattern of surface water from the heights you entered. Heights between points are interpolated. It assumes the drain pipe takes whatever the grate lets in, and ignores soaking, wind, roof runoff and blocked pipes. It is not a structural, waterproofing or municipal drainage check, and it cannot promise that a door stays dry.',
}

export type Key = keyof typeof en

const es: Record<Key, string> = {
  storm: 'Lluvia', trace: 'Trazar', sheet: 'Hoja', other: 'English', drawMine: 'Dibujar el mío', sample: 'Patio de ejemplo',
  rain: 'Lluvia', light: 'Leve 8', heavy: 'Fuerte 30', preset: '63', custom: 'Otra', rateUnit: 'mm/h', minutes: 'Minutos',
  again: 'Llover otra vez', stop: 'Parar la lluvia', cover: 'Tirar hojas al sumidero', wipe: 'Barrer las hojas', sill: 'umbral', slope: 'Piso',
  asMeasured: 'Como está', recut: 'Dar caída al sumidero', fall: 'Caída', door: 'Puerta', drain: 'Sumidero', speed: 'Velocidad del reloj',
  clock: 'Reloj de lluvia', litres: 'litros de lluvia', inDrain: 'al sumidero', standing: 'empozados', indoors: 'sobre umbrales',
  spare: 'mm bajo el umbral', atSill: 'Agua en el umbral', pouring: 'Lloviendo…', time: 'Tiempo',
  covered: 'Hay hojas en el sumidero. Arrastra sobre ellas.', raining: 'Llueve {rate} mm/h sobre {area} m²: {flow} litros por minuto.',
  stopped: 'Paró la lluvia. Drenando.', chalked: 'La tiza marca los charcos de esta lluvia.', noGl: 'Este navegador no tiene WebGL2, así que el patio se dibuja plano.',
  heightsNote: 'Alturas dibujadas ×{n}. Entre puntos medidos son estimadas.',
  outline: 'Contorno', length: 'Medida', doors: 'Puertas', walls: 'Bordes', heights: 'Alturas', rectangle: 'Crear rectángulo', width: 'Ancho m', depth: 'Fondo m',
  close: 'Cerrar forma', undo: 'Deshacer', clear: 'Empezar de cero', pour: 'Hacer llover', save: 'Guardar', remove: 'Quitar', tile: 'Baldosa', cement: 'Cemento', surface: 'Superficie',
  hintOutline: 'Toca cada esquina. Toca la primera otra vez para cerrar. Un cuadro es 1 m.',
  hintLength: 'Toca un lado y escribe su medida real.', hintDrain: 'Toca donde está el sumidero.',
  hintDoors: 'Toca un lado para poner una puerta. Toca una puerta para editarla.', hintWalls: 'Toca un lado para cambiar entre pared y borde abierto.',
  hintHeights: 'Toca un sitio y escribe la distancia del piso a la línea de agua. Más grande es más bajo.',
  needOutline: 'Primero dibuja el contorno.', needDrain: 'Coloca el sumidero o abre un borde.', needHeights: 'Ingresa al menos tres alturas.',
  sideLength: 'Largo del lado, m', reading: 'Del piso a la línea de agua, mm', doorWidth: 'Ancho de puerta, m', sillHeight: 'Umbral sobre el piso, mm',
  guide: 'Cómo medir con una manguera transparente', guide1: 'Llena de agua una manguera transparente, sin burbujas.', guide2: 'Fija una punta en la pared y marca su línea de agua. Lleva la otra punta a cada sitio.',
  guide3: 'El agua se nivela sola. Mide del piso a la línea de agua.',
  sheetTitle: 'Hoja de drenaje del patio', before: 'Antes', after: 'Después', print: 'Imprimir o guardar PDF', working: 'Haciendo llover dos veces…',
  proposed: 'pendiente propuesta {n}% al sumidero', asNow: 'tus cambios', drainClear: 'sumidero limpio', point: 'Punto', measured: 'Medido mm', target: 'Propuesto mm', change: 'Cambio mm',
  addScreed: 'rellenar', cut: 'picar', none: 'dejar', ponded: 'Área empozada', standingL: 'Agua que queda', reached: 'alcanzado a los',
  area: 'Área', stormLine: '{rate} mm/h durante {min} minutos', tight: 'Puerta {door}: esta pendiente no cabe bajo el umbral. Faltan {mm} mm.',
  highLow: 'Punto bajo: el sumidero. Punto alto: {point}, {mm} mm más arriba en {m} m.', limited: 'La caída se limita a {n}% para que el piso quede 10 mm bajo la puerta {door}.', aboveSill: 'Esta caída deja el piso muy cerca del umbral de la puerta {door}.',
  legend: 'El azul es agua empozada 90 s después de la lluvia. La línea blanca es la tiza a 2 mm de fondo.',
  asIs: 'Como está, con hojas', leavesOn: 'hojas en el sumidero', spareSill: 'seco, con {mm} mm de margen', badShape: 'Esos lados se cruzan o casi no encierran nada. Toca las esquinas otra vez, siguiendo el borde.',
  flat: 'Una caída de {n}% es menor que el 1.25% (1 en 80) que se suele pedir para baldosa exterior.', lift: 'Para 1.25%, sube el umbral de la puerta {door} {mm} mm, o acerca el sumidero.', flatShort: '{n} mm/m es menos que los 12.5 usuales para baldosa exterior.',
  limitsTitle: 'Límites de esta estimación',
  limits: 'Muestra un patrón probable del agua superficial según las alturas que ingresaste. Entre puntos las alturas se interpolan. Supone que la tubería recibe todo lo que deja pasar la rejilla, e ignora absorción, viento, agua del techo y tuberías tapadas. No es una revisión estructural, de impermeabilización ni de drenaje municipal, y no puede prometer que una puerta quede seca.',
}

export type Lang = 'en' | 'es'
let lang: Lang = 'en'

export const setLang = (next: Lang) => (lang = next)
export const getLang = () => lang

export const t = (key: Key, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), (lang === 'es' ? es : en)[key])
