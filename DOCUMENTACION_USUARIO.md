# Manual de Usuario — UniNet Simulator

**UniNet Simulator** es un simulador interactivo de red universitaria que permite observar cómo múltiples usuarios y dispositivos comparten un enlace de Internet con capacidad limitada, cuándo ocurre congestión y cómo se distribuye el ancho de banda disponible.

---

## 1. Cómo abrir y ejecutar el programa

1. Descomprime la carpeta `uninet-simulator` (si descargaste el archivo `.zip`).
2. Abre el archivo **`index.html`** haciendo doble clic con cualquier navegador web moderno (Chrome, Edge, Firefox, Safari).
3. No requiere instalación, servidor web ni conexión a Internet.

---

## 2. Estructura de la interfaz

La pantalla está dividida en **cuatro zonas claras**:

1. **Barra superior (Control de tiempo):**
   - **Reloj (`t = 0s / 300s`)**: Muestra el segundo simulado actual frente a la duración total ($T$).
   - **`▶ Iniciar` / `⏸ Pausar`**: Inicia o detiene el avance automático de la simulación.
   - **`+1s`**: Avanza exactamente un segundo simulado paso a paso para analizar cambios puntuales.
   - **`↺ Reiniciar`**: Restablece el reloj a `t = 0s` con la configuración actual y regenera los dispositivos.
   - **Selector de velocidad (`1x`, `2x`, `5x`, `10x`, `25x`)**: Controla cuántos segundos simulados transcurren por cada segundo real.
   - **`📊 Experimentación y Modelo`**: Abre una ventana con tres pestañas:
     - **6.1 Diseño y Réplicas**: Permite configurar el número de réplicas ($R$) y duración ($T$), ejecutar réplicas temporales completas sobre escenarios base y propuestos, proponer un nuevo escenario desde tu configuración actual y exportar la tabla estadística a `.csv`.
     - **6.2 Toma de Decisiones**: Genera recomendaciones prácticas automáticas basadas en las métricas de las réplicas ejecutadas.
     - **7. Registro Técnico y Supuestos**: Resume los supuestos del modelo, el flujo de 10 pasos y las tablas de referencia.

2. **Parte izquierda — Configuración de parámetros:**
   Aquí ajustas todas las variables de entrada usando el deslizador **o escribiendo directamente el número** en la caja de texto:
   - **Capacidad Internet ($B$)**: Ancho de banda total del enlace en Mbps (**rango: `1` a `1000 Mbps`**). Incluye botones rápidos (`20M`, `50M`, `100M`, `500M`, `1G`).
   - **Dispositivos ($N$)**: Cantidad inicial u objetivo de dispositivos conectados (**rango: `1` a `500`**).
   - **Duración ($T$)**: Tiempo total de la simulación en segundos simulados (**rango: `10` a `3600 s`**).
   - **Escala de consumo ($D_i$)**: Factor multiplicador experimental aplicado a la demanda de los dispositivos (**rango: `0.5×` a `3.0×`**).
   - **Llegadas y salidas dinámicas ($\lambda$)**:
     - Si está **activado**, entran y salen usuarios de la red durante la simulación y cambian de actividad al terminar su duración.
     - Si está **desactivado**, la cantidad de dispositivos permanece fija.
   - **Frecuencia de llegada ($\lambda$)**: Ritmo base de entrada de nuevos usuarios por segundo (**rango: `0` a `10.00 u/s`**).
   - **Política de asignación**:
     - *Equitativo (Fair Sharing · Base)*: Cuando hay congestión, reparte la capacidad de manera uniforme entre los dispositivos activos.
     - *Prioridad Videoconferencias*: Atiende primero la demanda de videoconferencias y reparte el ancho de banda restante entre las demás actividades.
   - **Probabilidad por Actividad ($P_i$)**: Deslizadores auto-ajustables que siempre suman `100%`, más perfiles predefinidos (`Base`, `Académico`, `Descanso`, `Saturación`).
   - **Escenarios de Prueba (Págs. 4 y 7)**: Botones rápidos para cargar los escenarios del modelo conceptual (*Bajo*, *Moderado*, *Alto*, *Saturación*, *Crítico* y el *Ejemplo de la Pág. 4*).

3. **Parte derecha — Resultados en vivo y Salón / Laboratorio:**
   - **Tarjetas superiores de resultados**:
     - **Demanda Total ($D_{\text{total}}$)**: Suma de los Mbps solicitados por todos los dispositivos activos.
     - **Consumo Real / Libre**: Mbps efectivamente transmitidos y capacidad aún disponible.
     - **Utilización ($U$) y Estado**: Porcentaje de carga respecto a $B$, acompañado de la etiqueta **Normal** (`< 80%`), **Degradación** (`80% – 100%`) o **Congestión** (`> 100%`).
     - **Impacto en la Red**: Tiempo de respuesta estimado (ms), cantidad de dispositivos afectados y porcentaje de pérdida simulada.
   - **Salón / Laboratorio de Cómputo**:
     Representa un salón grande dividido en 4 zonas (`ZONA A`, `ZONA B`, `ZONA C`, `ZONA D`), con el **Enlace a Internet** y el **Router / Nodo** central en la cabecera.
     - Si conectas entre `1` y `200` dispositivos, se muestran **200 estaciones** organizadas en mesas de trabajo.
     - Si superas `200` dispositivos (`201` a `500`), el salón cambia automáticamente a **Modo Campus (500 estaciones)**.
     - Los íconos muestran computadoras y celulares coloreados según lo que hacen:
       - 🔵 **Azul (`Navegación web`)**: `0.5 – 2 Mbps`
       - 🟣 **Violeta (`Streaming y video`)**: `2 – 8 Mbps`
       - 🟢 **Verde (`Videoconferencia`)**: `1 – 4 Mbps`
       - 🟠 **Ámbar (`Descarga de archivos`)**: `5 – 20 Mbps`
       - 🔴 **Anillo rojo**: Dispositivo **degradado** (recibe menos ancho de banda del que solicitó).

4. **Parte baja — Dashboard Técnico en Tiempo Real:**
   Se actualiza cada segundo simulado con cuatro gráficas interactivas (pasa el cursor sobre ellas para ver los valores exactos):
   1. **Demanda Total vs. Consumo Real y Capacidad**: Muestra si la demanda supera la línea discontinua de capacidad $B$ (zona sombreada en rojo).
   2. **Utilización ($U\%$), Pérdida y Latencia**: Evolución simultánea del porcentaje de uso, pérdida de tráfico y tiempo de respuesta en milisegundos.
   3. **Solicitado vs. Asignado por Dispositivo**: Compara el ancho de banda pedido por cada dispositivo frente al asignado realmente y la cuota base $B/N$.
   4. **Consumo por Tipo de Actividad**: Barras horizontales comparando demanda solicitada y consumo asignado por categoría.
   - Al final encontrarás un desplegable (**Ver tabla de dispositivos activos y bitácora de eventos**) con el listado detallado y el registro cronológico de eventos.

---

## 3. Interacción directa con los dispositivos

- **Pasar el cursor** sobre cualquier equipo en el salón muestra un cuadro flotante con su código (`DEV-001`), tipo (`PC` o `Celular`), actividad y Mbps asignados frente a solicitados.
- **Hacer clic** sobre un equipo abre el **Inspector contextual** debajo de la leyenda del salón, donde puedes:
  - Consultar el tipo de usuario virtual (*Estudiante*, *Docente*, *Investigador*).
  - Cambiar manualmente su actividad en tiempo real.
  - Desconectarlo manualmente de la red.
- Los botones **`+10`** y **`-10`** sobre el salón permiten añadir o retirar 10 dispositivos al instante para probar picos de demanda.
- Las casillas **`Enlaces`** y **`Mbps`** activan o desactivan las líneas animadas al Router y las etiquetas numéricas sobre cada puesto.

---

## 4. Ejemplos rápidos de experimentación

- **Comprobar el reparto equitativo (Ejemplo Pág. 4):**
  Abre `Escenarios de Prueba` en el panel izquierdo y haz clic en **`Ej. Pág. 4 (5×8M / 20M)`**. Verás 5 dispositivos solicitando `8 Mbps` cada uno (`40 Mbps` totales) sobre un enlace de `20 Mbps`: el sistema entra en **Congestión** (`200%` de utilización) y asigna exactamente `4.00 Mbps` a cada dispositivo.
- **Comparar políticas ante saturación:**
  Carga el escenario **`Saturación (100 / 100M)`**, observa cuántos dispositivos quedan degradados con *Fair Sharing* y luego cambia **Política de asignación** a *Prioridad Videoconferencias* para ver en la gráfica 3 y 4 cómo se protege el tráfico en tiempo real frente a descargas y streaming.
- **Probar escala masiva:**
  Ajusta **Dispositivos ($N$)** a `450` y **Capacidad ($B$)** a `1000 Mbps` (o `200 Mbps` para forzar congestión severa) y sube la velocidad a `10x` o `25x`.
