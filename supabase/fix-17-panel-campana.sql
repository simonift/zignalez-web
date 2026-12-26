-- ═══════════════════════════════════════════════════════════════════
-- fix-17 · Panel de campaña en el admin: tareas, promociones pagadas,
--          métricas semanales de Spotify for Artists y registro de playlists
-- Zignalez · 07-11-2026
--
--   POR QUÉ: la campaña de ORBITÁNDOTE vive repartida en un prompt maestro,
--   un doc, una planilla de playlists y capturas de pantalla. Nada de eso se
--   puede actualizar desde el teléfono ni comparar semana a semana. Estas
--   cuatro tablas lo juntan en el admin (assets/admin-campana.js).
--
--   ACCESO: solo admin. RLS con public.is_admin() (fix-01) en las cuatro
--   operaciones. anon no tiene GRANT. Ningún dato de fans: son datos del
--   artista sobre su propia campaña.
--
--   SEMILLA: carga el estado al 07-11-2026 con ON CONFLICT DO NOTHING, así
--   que correrlo de nuevo NO pisa lo que se haya editado desde el panel.
--   Las escuchas por playlist quedan vacías a propósito: no hay dato
--   verificado todavía (se llenan desde Spotify for Artists).
--
--   IDEMPOTENTE. Correr DESPUÉS de fix-01..16.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Tareas de campaña ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.campana_tareas (
  id          text PRIMARY KEY,                 -- 'A1', 'B4', 'F2'…
  campana     text NOT NULL DEFAULT 'orbitandote',
  bloque      text NOT NULL,                    -- 'A · Noche del estreno'…
  rol         text,
  tarea       text NOT NULL,
  plazo       date,
  estado      text NOT NULL DEFAULT 'pendiente'
              CHECK (estado IN ('pendiente','en_curso','hecha','bloqueada','descartada')),
  nota        text,
  orden       int  NOT NULL DEFAULT 0,
  actualizado timestamptz NOT NULL DEFAULT now()
);

-- ── 2. Promociones pagadas ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.campana_promos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana        text NOT NULL DEFAULT 'orbitandote',
  plataforma     text NOT NULL,                 -- Instagram, TikTok, YouTube…
  pieza          text NOT NULL,
  destino        text,
  presupuesto_clp int CHECK (presupuesto_clp IS NULL OR presupuesto_clp >= 0),
  total_clp      int CHECK (total_clp IS NULL OR total_clp >= 0),  -- con IVA
  inicio         date,
  dias           int CHECK (dias IS NULL OR dias > 0),
  estado         text NOT NULL DEFAULT 'en_revision'
                 CHECK (estado IN ('borrador','en_revision','activa','terminada','rechazada')),
  resultado      text,
  creado         timestamptz NOT NULL DEFAULT now()
);

-- ── 3. Métricas semanales (Spotify for Artists, ingreso manual) ─────
CREATE TABLE IF NOT EXISTS public.metricas_semana (
  fecha          date PRIMARY KEY,              -- día de la lectura
  oyentes        int CHECK (oyentes IS NULL OR oyentes >= 0),
  reproducciones int CHECK (reproducciones IS NULL OR reproducciones >= 0),
  seguidores     int CHECK (seguidores IS NULL OR seguidores >= 0),
  ventana        text NOT NULL DEFAULT '7 días',
  fuente         text NOT NULL DEFAULT 'Spotify for Artists',
  nota           text,
  creado         timestamptz NOT NULL DEFAULT now()
);

-- ── 4. Registro de playlists ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.campana_playlists (
  spotify_id     text PRIMARY KEY,
  titulo         text NOT NULL,
  serie          text,                          -- 'Genéricas 05-11', 'J', 'Tendencia'
  tema_zignalez  text,
  puesto         int CHECK (puesto IS NULL OR puesto > 0),
  temas          int CHECK (temas IS NULL OR temas >= 0),
  publica        boolean NOT NULL DEFAULT false,
  escuchas_28d   int CHECK (escuchas_28d IS NULL OR escuchas_28d >= 0),
  creada         date,
  nota           text,
  actualizado    timestamptz NOT NULL DEFAULT now()
);

-- ── RLS: solo admin ─────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['campana_tareas','campana_promos','metricas_semana','campana_playlists'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admin todo" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Admin todo" ON public.%I FOR ALL TO authenticated
                    USING (public.is_admin()) WITH CHECK (public.is_admin())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ── Semilla: tareas (prompt maestro 05-11 + lo agregado después) ────
INSERT INTO public.campana_tareas (id, bloque, rol, tarea, plazo, estado, nota, orden) VALUES
 ('A1','A · Noche del estreno','MKT-DSP','Enlace oficial del sencillo en Spotify','2026-11-05','hecha','open.spotify.com/album/74NiM3SYExUYgtT4vTIy55',10),
 ('A2','A · Noche del estreno','MKT-CONT','Clip 2 (estribillo) en Short, Reel, TikTok y Threads','2026-11-05','pendiente','Confirmar qué se publicó: en Instagram está el reel de portada',20),
 ('A3','A · Noche del estreno','MKT-DSP','Link en bio de Instagram y TikTok al tema','2026-11-05','en_curso','Instagram OK. TikTok y el 2º enlace de Instagram siguen con LUCE BIEN',30),
 ('A4','A · Noche del estreno','MKT-COM','Historia "Ya salió" con sticker de enlace','2026-11-05','pendiente',NULL,40),
 ('A5','A · Noche del estreno','MKT-DSP','Correo a División Rec: curador + Content ID','2026-11-05','en_curso','Borrador en Gmail, falta enviar',50),
 ('A6','A · Noche del estreno','ART-WEB','Sitio y ruleta con ORBITÁNDOTE publicado','2026-11-06','hecha','Desplegado 06-11; commits 7812a81, c1f4f35, 38637b1',60),
 ('A9','A · Noche del estreno','ART-SIMON','Wrapped 2026: mensaje en video ≤30 s en Spotify for Artists','2026-11-06','pendiente','Vencía el 06-11 según División Rec: confirmar',70),
 ('B1','B · Días 1 a 3','MKT-DSP','Revisar si entró a Release Radar (pestaña Playlists)','2026-11-06','pendiente',NULL,110),
 ('B2','B · Días 1 a 3','ART-CREA','Canvas de Spotify desde el teaser 3D','2026-11-06','pendiente',NULL,120),
 ('B3','B · Días 1 a 3','MKT-CONT','Clip 1 (gancho) en Short, Reel y TikTok','2026-11-06','pendiente',NULL,130),
 ('B4','B · Días 1 a 3','ART-DER','Lyric video completo como oculto en YouTube y revisar reclamos','2026-11-06','pendiente','Distribuye The Orchard: riesgo de Content ID probable',140),
 ('B5','B · Días 1 a 3','ART-CREA','Teaser en 4:5 y versión "YA DISPONIBLE"','2026-11-07','pendiente',NULL,150),
 ('B6','B · Días 1 a 3','MKT-CONT','Clip 3 ("Versace") en Short, Reel y TikTok','2026-11-07','pendiente',NULL,160),
 ('B8','B · Días 1 a 3','ART-SIMON','Video propio grabado con el tema','2026-11-08','pendiente',NULL,170),
 ('B9','B · Días 1 a 3','MKT-DATA','Lectura 24 h por clip y elegir ganador','2026-11-08','pendiente',NULL,180),
 ('B10','B · Días 1 a 3','ART-DER','Registrar ORBITÁNDOTE en IMRO','2026-11-08','pendiente',NULL,190),
 ('C1','C · Días 4 a 7','ART-DER','Decidir publicación del video completo','2026-11-09','pendiente',NULL,210),
 ('C2','C · Días 4 a 7','MKT-PAID','Evaluar promoción de Instagram y decidir si se repite','2026-11-09','pendiente',NULL,220),
 ('C5','C · Días 4 a 7','MKT-DATA','Reporte semana 1 contra línea base','2026-11-12','pendiente',NULL,230),
 ('C6','C · Días 4 a 7','ORQ','Retro: qué se repite en el próximo estreno','2026-11-12','pendiente',NULL,240),
 ('F1','F · Facebook','ART-SIMON','Página de Facebook Zignalez creada','2026-11-06','hecha','facebook.com/profile.php?id=61596297240931',310),
 ('F2','F · Facebook','ART-SIMON','Conectar Instagram a la página y activar Reels en Facebook','2026-11-07','bloqueada','Facebook restringió la acción el 06-11: reintentar desde la app',320),
 ('F3','F · Facebook','ART-SIMON','Foto de perfil, enlaces y botón de la página','2026-11-07','pendiente','Foto en zignalez-pipeline/marca/zignalez-perfil.jpg',330),
 ('P1','P · Playlists','MKT-DSP','Playlist del día desde tendencias (tarea programada 9:34)','2026-11-07','en_curso','Queda privada hasta aprobar',410)
ON CONFLICT (id) DO NOTHING;

-- ── Semilla: promoción ──────────────────────────────────────────────
INSERT INTO public.campana_promos (plataforma, pieza, destino, presupuesto_clp, total_clp, inicio, dias, estado, resultado)
SELECT 'Instagram','Reel ORBITÁNDOTE (portada)','zignalez.cl/link?utm_source=instagram&utm_medium=paid',6999,8329,'2026-11-06',3,'en_revision',
       'Estimación de Instagram: 68–668 impresiones, ~6 visitas al sitio'
WHERE NOT EXISTS (SELECT 1 FROM public.campana_promos WHERE plataforma='Instagram' AND inicio='2026-11-06');

-- ── Semilla: línea base ─────────────────────────────────────────────
INSERT INTO public.metricas_semana (fecha, oyentes, reproducciones, seguidores, nota) VALUES
 ('2026-11-05', 593, 3548, 154, 'Línea base: últimos 7 días, captura de S4A a las 20:04 del estreno')
ON CONFLICT (fecha) DO NOTHING;

-- ── Semilla: playlists ──────────────────────────────────────────────
INSERT INTO public.campana_playlists (spotify_id, titulo, serie, tema_zignalez, puesto, temas, publica, creada, nota) VALUES
 ('0DTPOKAGUBnARyHnGG9qTg','Benja Valencia, Katteyes, SINAKA, Swift 047 - LA PLAYA (feat. Flackoloyal) [Video Oficial]','Tendencia','ORBITANDOTE',6,32,true,'2026-11-06','#1 en tendencias YouTube Chile el 06-11'),
 ('5mrraqxKBI0IxhsgM1mHtY','EL ALBAÑIL CUMBIERO (El Lauti) ENGANCHADO en VIVO en LA JUNTADA DE LOS ARTISTAS','J','LUCE BIEN',6,27,false,'2026-10-24','Piloto J1: confirmar si se publicó'),
 ('0Gpu7zP3F0XQcSmceIpjSV','Déjate Llevar (Remix) - El Bai x Jere Klein x Simonpizarro x Mateo on the Beatz','J','TNT',4,35,false,'2026-10-24',NULL),
 ('0JungBegCvcOc393rGRHLM','LLEFLIGHT, TOBAL MJ, AG DADDY - EN MI ALCOBA','J','LUCE BIEN',5,35,false,'2026-10-24',NULL),
 ('63QsktRNY6DLp7Sah83VaZ','KRIS R ❌ CRIS MJ - LAMBO','J','RXRX',4,35,false,'2026-10-24',NULL),
 ('4FvfuJ6TVTgSgXNnMvrrLr','MILAN DIDIER + DRAKOMAFIA - ZONA ROJA','J','Gatas & Gangster´s - Remix',7,33,false,'2026-10-24',NULL),
 ('7IpRvA2taXQIqbdZmUIjq2','CRIS MJ | DJ TAO Turreo Sessions #20','J','RXRX',7,35,false,'2026-10-24',NULL),
 ('5JplPYWhx8rOa2RIftY9Py','Lo Mejor de Zignalez','Genéricas 05-11','Catálogo',NULL,12,true,'2026-11-05','Fijar en el perfil de artista'),
 ('1O1pkqQcASJqnKaXeewhuZ','Zignalez y Colaboraciones','Genéricas 05-11','Colaboraciones',NULL,30,true,'2026-11-05','Fijar en el perfil de artista'),
 ('55FWPyCSG387VtALEATuAv','Perreo Chileno 2026','Genéricas 05-11','ORBITANDOTE',1,30,true,'2026-11-05','Viola la regla: tema en #1 y 2 temas propios'),
 ('64xDy9uo5gktwSL1wAN68u','Reggaetón Romántico Para Dedicar','Genéricas 05-11','ORBITANDOTE',1,30,true,'2026-11-05','Viola la regla: tema en #1'),
 ('6Kdpi5oJiQ5QWetDyHXSyZ','Reggaetón Nocturno Urbano','Genéricas 05-11','ORBITANDOTE',1,30,true,'2026-11-05','Viola la regla: tema en #1'),
 ('1INvZM6SN6SxzB4OloWmW5','Atardecer Playa Reggaetón Tropical','Genéricas 05-11','ORBITANDOTE',1,25,true,'2026-11-05','Viola la regla: tema en #1'),
 ('52e4oN6OIzNryXoxsizaD7','Novedades Urbano Chileno','Genéricas 05-11','ORBITANDOTE',1,30,true,'2026-11-05','Viola la regla: tema en #1'),
 ('7mtUNdEwTNoeB2zixqW5SG','Previa Carrete Urbano Latino','Genéricas 05-11','ORBITANDOTE',2,30,true,'2026-11-05',NULL),
 ('4KOwnuZnazzDtWMvE1ZgUA','Reggaetón Espacial Nocturno Chileno','Genéricas 05-11','ORBITANDOTE',1,4,true,'2026-11-05','Solo 4 temas: completar o despublicar'),
 ('6FI7zsKJxc5mCZMSLD6e7N','Reggaetón Sensual Lento Latino','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('10HssFari3oQtjTn4cFEhs','Perreo Romántico Madrugada','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('4llnt3lbZ0xsZQNxf8F3Fe','Verano Fiesta Reggaetón Latino','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('1sxjppQdyIW7ADrtKbY5IP','Reggaetón Para Bailar Pegado','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('6203nkhrkiyWVgg6aEi5y8','R&B Latino Urbano Chill Nocturno','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('2UCcsQoKH6JMG6GkudQV1k','Perreo Espacial Galáctico','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('0LtFDnpO7Bxndjt3eL8MRK','Reggaetón Chileno Nuevo','Genéricas 05-11','ORBITANDOTE',NULL,30,true,'2026-11-05','Sin revisar'),
 ('3UAcd9n8MYvAxTY0U4tCW0','Noche de Carrete Santiago Urbano','Genéricas 05-11','LUCE BIEN',2,30,true,'2026-11-05','Falta EL PARTY'),
 ('2wWUj2gYsbHFt6h6RjyqHe','Trap Chileno y Latino Actual','Genéricas 05-11','LA DATA',2,30,true,'2026-11-05',NULL),
 ('4X8SXwcnzeceHOi6DA1UC1','Urbano Underground Chileno','Genéricas 05-11','RXRX',2,30,true,'2026-11-05',NULL),
 ('10R74dseSVA2NTsFIMmmG2','Reggaetón Old School y Nuevo','Genéricas 05-11','Noche De San Juan',2,30,true,'2026-11-05',NULL),
 ('3BJBeIegONehqet2azn4kx','Reggaetón Trap Gimnasio Energía','Genéricas 05-11','TNT',1,30,true,'2026-11-05','Viola la regla: tema en #1'),
 ('2Rbv7KiV1GIQE8cppgqGIz','Despecho Urbano Latino','Genéricas 05-11','Cura',NULL,30,true,'2026-11-05','Sin revisar'),
 ('47TqZkskOJPEx2HE5ITlzJ','Urbano MX & CL','Genéricas 05-11','Gatas & Gangster´s - Remix',NULL,30,true,'2026-11-05','Sin revisar'),
 ('4dWERgrmoO4yjTyYK1e2uK','Flow De Lujo Ostentación','Genéricas 05-11','ALTA GAMA',NULL,30,true,'2026-11-05','Sin revisar'),
 ('3V7xAWChiGgyTsMC9sn8rn','Fiesta Urbana Latina','Genéricas 05-11','EL PARTY',1,30,true,'2026-11-05','Viola la regla: tema en #1'),
 ('0czKcLj58Du217EfeCqBg8','Previa Depa Reggaetón Chileno','Genéricas 05-11','XTUBIEN',NULL,30,true,'2026-11-05','Sin revisar')
ON CONFLICT (spotify_id) DO NOTHING;

COMMIT;

-- Verificación esperada: tareas=24 | promos=1 | metricas=1 | playlists=33 | politicas=4
SELECT 'tareas='     || (SELECT count(*) FROM public.campana_tareas)::text   ||
       ' | promos='  || (SELECT count(*) FROM public.campana_promos)::text   ||
       ' | metricas='|| (SELECT count(*) FROM public.metricas_semana)::text  ||
       ' | playlists='|| (SELECT count(*) FROM public.campana_playlists)::text ||
       ' | politicas='|| (SELECT count(*) FROM pg_policies WHERE policyname='Admin todo'
                          AND tablename IN ('campana_tareas','campana_promos','metricas_semana','campana_playlists'))::text
       AS resultado;
