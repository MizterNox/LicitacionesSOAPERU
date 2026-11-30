# Actualidad y orientación para participar

Las fases 3 y 4 de mejora documental separan publicación, actualización en OECE y consulta registrada al incorporar una versión. La última no representa una comprobación en vivo ni cada contacto posterior del recolector. Cuando falta un dato se muestra sin confirmar; no se sustituye por otra fecha. El orden por publicación aprovecha la hora de `raw_payload.tender.datePublished` cuando coincide con la fecha normalizada; los registros con solo día conservan esa precisión. El orden por actualización usa `source_updated_at`. Los empates se resuelven de forma estable por identificador y las fechas desconocidas quedan al final.

La tabla y las tarjetas muestran publicación y actualización; ficha y vista rápida añaden la consulta registrada. Las exportaciones conservan las tres columnas. El aviso de alcance indica registros indexados, coincidencias y ventana del recorrido, con extracción parcial o finalizada. Un recorrido finalizado no implica cobertura completa del portal ni que todos los procedimientos sigan abiertos. No se cambia la fuente oficial ni el presupuesto de extracción.

La sección **Cómo participar** distingue modalidades explícitas de contrato menor, procedimientos de selección identificables y regímenes cuyo canal debe verificarse. Usa las mismas reglas de modalidad menor que la clasificación vigente; un importe bajo, la especialidad TI o el objeto Servicios no seleccionan por sí solos el canal de contratos menores. Una modalidad menor con monto contradictorio requiere verificación. Los estados terminales y los cierres vencidos generan una advertencia antes de la orientación general.

Los enlaces abren páginas oficiales de orientación y accesos generales; no se presentan como fichas individuales. Se incluye la nomenclatura y entidad para buscar el procedimiento, el recorrido general y una lista de preparación sin afirmar que el usuario cumple requisitos. LicitLens no almacena claves RNP/SOL, inscribe participantes ni presenta propuestas. La guía del módulo y las instrucciones de la entidad determinan el canal y los requisitos aplicables.

Fuentes oficiales revisadas el 29 de noviembre de 2026:

- [Acceso para proveedores y módulos del SEACE](https://www.gob.pe/7506).
- [Participar en procedimientos de selección](https://www.gob.pe/8205-participar-en-procedimientos-de-selecci-n-de-entidades-p-blicas).
- [Gestionar contratos menores](https://www.gob.pe/70088).

No requiere migración SQL, modificar usuarios, actualizar el recolector o instalar modelos de IA. La extracción y el resumen de documentos pertenecen a fases posteriores; los correos permanecen pendientes.
