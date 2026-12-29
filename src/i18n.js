'use strict';
/* Interface languages. English is the default and its text is the lookup key.
   To add a language: add its code and name to LANGS, then one column to every row of TEXTS. */
const LANGS = { en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español', it: 'Italiano', pt: 'Português', nl: 'Nederlands' };
const TEXTS = [
  // en, fr, de, es, it, pt, nl
  ['Local PDF editor', 'Éditeur PDF local', 'Lokaler PDF-Editor', 'Editor de PDF local', 'Editor PDF locale', 'Editor de PDF local', 'Lokale PDF-editor'],
  ['PDF editor', 'Éditeur PDF', 'PDF-Editor', 'Editor de PDF', 'Editor PDF', 'Editor de PDF', 'PDF-editor'],
  ['Language', 'Langue', 'Sprache', 'Idioma', 'Lingua', 'Idioma', 'Taal'],
  ['Light theme', 'Thème clair', 'Helles Design', 'Tema claro', 'Tema chiaro', 'Tema claro', 'Licht thema'],
  ['Dark theme', 'Thème sombre', 'Dunkles Design', 'Tema oscuro', 'Tema scuro', 'Tema escuro', 'Donker thema'],
  ['Settings', 'Réglages', 'Einstellungen', 'Ajustes', 'Impostazioni', 'Definições', 'Instellingen'],
  // Main toolbar
  ['Add PDF / images', 'Ajouter PDF / images', 'PDF / Bilder hinzufügen', 'Añadir PDF / imágenes', 'Aggiungi PDF / immagini', 'Adicionar PDF / imagens', 'PDF / afbeeldingen toevoegen'],
  ['Right', 'Droite', 'Rechts', 'Derecha', 'Destra', 'Direita', 'Rechts'],
  ['Rotate 90° left', 'Pivoter de 90° à gauche', 'Um 90° nach links drehen', 'Girar 90° a la izquierda', 'Ruota di 90° a sinistra', 'Rodar 90° para a esquerda', '90° linksom draaien'],
  ['Rotate 90° right', 'Pivoter de 90° à droite', 'Um 90° nach rechts drehen', 'Girar 90° a la derecha', 'Ruota di 90° a destra', 'Rodar 90° para a direita', '90° rechtsom draaien'],
  ['Delete', 'Supprimer', 'Löschen', 'Eliminar', 'Elimina', 'Eliminar', 'Verwijderen'],
  ['Select all', 'Tout cocher', 'Alle auswählen', 'Marcar todo', 'Seleziona tutto', 'Marcar tudo', 'Alles kiezen'],
  ['Select none', 'Tout décocher', 'Keine auswählen', 'Desmarcar todo', 'Deseleziona tutto', 'Desmarcar tudo', 'Niets kiezen'],
  ['Redo', 'Rétablir', 'Wiederholen', 'Rehacer', 'Ripristina', 'Refazer', 'Opnieuw'],
  ['Undo', 'Annuler', 'Rückgängig', 'Deshacer', 'Annulla', 'Anular', 'Ongedaan maken'],
  ['Name', 'Nom', 'Name', 'Nombre', 'Nome', 'Nome', 'Naam'],
  ['Download PDF', 'Télécharger le PDF', 'PDF herunterladen', 'Descargar PDF', 'Scarica PDF', 'Transferir PDF', 'PDF downloaden'],
  ['Preview', 'Aperçu', 'Vorschau', 'Vista previa', 'Anteprima', 'Pré-visualizar', 'Voorbeeld'],
  ['Close', 'Fermer', 'Schließen', 'Cerrar', 'Chiudi', 'Fechar', 'Sluiten'],
  ['Page {n}', 'Page {n}', 'Seite {n}', 'Página {n}', 'Pagina {n}', 'Página {n}', 'Pagina {n}'],
  ['-edited', '-modifié', '-bearbeitet', '-editado', '-modificato', '-editado', '-bewerkt'],
  // Page list
  ['Drop PDFs or images here', 'Déposez ici des PDF ou des images', 'PDFs oder Bilder hier ablegen', 'Suelta aquí archivos PDF o imágenes', 'Trascina qui PDF o immagini', 'Largue aqui PDF ou imagens', 'Sleep PDF’s of afbeeldingen hierheen'],
  ['or click to choose them. Everything stays on your device.', 'ou cliquez pour les choisir. Tout reste sur votre appareil.', 'oder zum Auswählen klicken. Alles bleibt auf Ihrem Gerät.', 'o haz clic para elegirlos. Todo se queda en tu dispositivo.', 'o fai clic per sceglierli. Tutto resta sul tuo dispositivo.', 'ou clique para os escolher. Tudo fica no seu dispositivo.', 'of klik om ze te kiezen. Alles blijft op je apparaat.'],
  ['Document pages', 'Pages du document', 'Seiten des Dokuments', 'Páginas del documento', 'Pagine del documento', 'Páginas do documento', 'Pagina’s van het document'],
  ['Move page earlier', 'Avancer la page', 'Seite nach vorne verschieben', 'Mover la página antes', 'Sposta la pagina indietro', 'Mover a página para antes', 'Pagina naar voren verplaatsen'],
  ['Move page later', 'Reculer la page', 'Seite nach hinten verschieben', 'Mover la página después', 'Sposta la pagina avanti', 'Mover a página para depois', 'Pagina naar achteren verplaatsen'],
  ['Delete page', 'Supprimer la page', 'Seite löschen', 'Eliminar la página', 'Elimina la pagina', 'Eliminar a página', 'Pagina verwijderen'],
  ['Place / straighten', 'Placer / redresser', 'Platzieren / ausrichten', 'Colocar / enderezar', 'Posiziona / raddrizza', 'Posicionar / endireitar', 'Plaatsen / rechtzetten'],
  ['Place or straighten the image on the page', 'Placer ou redresser l’image sur la page', 'Bild auf der Seite platzieren oder gerade ausrichten', 'Colocar o enderezar la imagen en la página', 'Posiziona o raddrizza l’immagine nella pagina', 'Posicionar ou endireitar a imagem na página', 'Afbeelding op de pagina plaatsen of rechtzetten'],
  ['Straighten / crop', 'Redresser / recadrer', 'Ausrichten / zuschneiden', 'Enderezar / recortar', 'Raddrizza / ritaglia', 'Endireitar / recortar', 'Rechtzetten / bijsnijden'],
  ['Straighten or crop the page', 'Redresser ou recadrer la page', 'Seite gerade ausrichten oder zuschneiden', 'Enderezar o recortar la página', 'Raddrizza o ritaglia la pagina', 'Endireitar ou recortar a página', 'Pagina rechtzetten of bijsnijden'],
  ['Text / signature / image', 'Texte / signature / image', 'Text / Unterschrift / Bild', 'Texto / firma / imagen', 'Testo / firma / immagine', 'Texto / assinatura / imagem', 'Tekst / handtekening / afbeelding'],
  ['Add text, a signature or an image to the page', 'Ajouter du texte, une signature ou une image sur la page', 'Text, Unterschrift oder Bild zur Seite hinzufügen', 'Añadir texto, una firma o una imagen a la página', 'Aggiungi testo, una firma o un’immagine alla pagina', 'Adicionar texto, uma assinatura ou uma imagem à página', 'Tekst, een handtekening of een afbeelding aan de pagina toevoegen'],
  ['(p. {n})', '(p. {n})', '(S. {n})', '(pág. {n})', '(pag. {n})', '(pág. {n})', '(p. {n})'],
  ['Click to select, double-click to crop, drag to move', 'Cliquer pour sélectionner, double-cliquer pour recadrer, glisser pour déplacer', 'Klicken zum Auswählen, doppelklicken zum Zuschneiden, ziehen zum Verschieben', 'Haz clic para seleccionar, doble clic para recortar, arrastra para mover', 'Fai clic per selezionare, doppio clic per ritagliare, trascina per spostare', 'Clique para selecionar, duplo clique para recortar, arraste para mover', 'Klik om te kiezen, dubbelklik om bij te snijden, sleep om te verplaatsen'],
  ['Select page {n}', 'Sélectionner la page {n}', 'Seite {n} auswählen', 'Seleccionar la página {n}', 'Seleziona la pagina {n}', 'Selecionar a página {n}', 'Pagina {n} kiezen'],
  ['1 page.', '1 page.', '1 Seite.', '1 página.', '1 pagina.', '1 página.', '1 pagina.'],
  ['{n} pages.', '{n} pages.', '{n} Seiten.', '{n} páginas.', '{n} pagine.', '{n} páginas.', '{n} pagina’s.'],
  ['1 selected.', '1 sélectionnée.', '1 ausgewählt.', '1 seleccionada.', '1 selezionata.', '1 selecionada.', '1 gekozen.'],
  ['{n} selected.', '{n} sélectionnées.', '{n} ausgewählt.', '{n} seleccionadas.', '{n} selezionate.', '{n} selecionadas.', '{n} gekozen.'],
  ['With nothing selected, rotation applies to all pages.', 'Sans sélection, la rotation s’applique à toutes les pages.', 'Ohne Auswahl gilt das Drehen für alle Seiten.', 'Sin selección, el giro se aplica a todas las páginas.', 'Senza selezione, la rotazione si applica a tutte le pagine.', 'Sem seleção, a rotação aplica-se a todas as páginas.', 'Zonder keuze geldt het draaien voor alle pagina’s.'],
  // Messages
  ['Reading {name}…', 'Lecture de {name}…', '{name} wird gelesen…', 'Leyendo {name}…', 'Lettura di {name}…', 'A ler {name}…', '{name} wordt gelezen…'],
  ['Creating the PDF…', 'Création du PDF…', 'PDF wird erstellt…', 'Creando el PDF…', 'Creazione del PDF…', 'A criar o PDF…', 'PDF wordt gemaakt…'],
  ['protected PDF. Remove its protection first.', 'PDF protégé. Retirez d’abord sa protection.', 'geschütztes PDF. Entfernen Sie zuerst den Schutz.', 'PDF protegido. Quita primero la protección.', 'PDF protetto. Rimuovi prima la protezione.', 'PDF protegido. Remova primeiro a proteção.', 'beveiligde PDF. Verwijder eerst de beveiliging.'],
  ['unreadable or damaged PDF.', 'PDF illisible ou endommagé.', 'PDF nicht lesbar oder beschädigt.', 'PDF ilegible o dañado.', 'PDF illeggibile o danneggiato.', 'PDF ilegível ou danificado.', 'onleesbare of beschadigde PDF.'],
  ['image too large.', 'image trop grande.', 'Bild zu groß.', 'imagen demasiado grande.', 'immagine troppo grande.', 'imagem demasiado grande.', 'afbeelding te groot.'],
  ['format not supported by this browser.', 'format non pris en charge par ce navigateur.', 'Format wird von diesem Browser nicht unterstützt.', 'formato no compatible con este navegador.', 'formato non supportato da questo browser.', 'formato não suportado por este navegador.', 'formaat wordt niet ondersteund door deze browser.'],
  ['image without dimensions.', 'image sans dimensions.', 'Bild ohne Abmessungen.', 'imagen sin dimensiones.', 'immagine senza dimensioni.', 'imagem sem dimensões.', 'afbeelding zonder afmetingen.'],
  ['choose an image, not a PDF.', 'choisissez une image, pas un PDF.', 'wählen Sie ein Bild, kein PDF.', 'elige una imagen, no un PDF.', 'scegli un’immagine, non un PDF.', 'escolha uma imagem, não um PDF.', 'kies een afbeelding, geen PDF.'],
  ['Preview unavailable', 'Aperçu indisponible', 'Vorschau nicht verfügbar', 'Vista previa no disponible', 'Anteprima non disponibile', 'Pré-visualização indisponível', 'Voorbeeld niet beschikbaar'],
  ['the image {name} is damaged', 'l’image {name} est endommagée', 'das Bild {name} ist beschädigt', 'la imagen {name} está dañada', 'l’immagine {name} è danneggiata', 'a imagem {name} está danificada', 'de afbeelding {name} is beschadigd'],
  ['Keep in this browser', 'Garder dans ce navigateur', 'In diesem Browser behalten', 'Guardar en este navegador', 'Conserva in questo browser', 'Guardar neste navegador', 'In deze browser bewaren'],
  ['The document stays in this browser after the page is closed or reloaded. Nothing is sent.', 'Le document reste dans ce navigateur après fermeture ou rechargement de la page. Rien n’est envoyé.', 'Das Dokument bleibt nach dem Schließen oder Neuladen der Seite in diesem Browser. Es wird nichts gesendet.', 'El documento permanece en este navegador al cerrar o recargar la página. No se envía nada.', 'Il documento resta in questo browser dopo la chiusura o il ricaricamento della pagina. Non viene inviato nulla.', 'O documento fica neste navegador depois de fechar ou recarregar a página. Nada é enviado.', 'Het document blijft in deze browser na het sluiten of herladen van de pagina. Er wordt niets verzonden.'],
  ['Restoring the saved document…', 'Restauration du document enregistré…', 'Gespeichertes Dokument wird wiederhergestellt…', 'Restaurando el documento guardado…', 'Ripristino del documento salvato…', 'A restaurar o documento guardado…', 'Opgeslagen document wordt hersteld…'],
  ['The saved document could not be restored: {error}', 'Le document enregistré n’a pas pu être restauré : {error}', 'Das gespeicherte Dokument konnte nicht wiederhergestellt werden: {error}', 'No se pudo restaurar el documento guardado: {error}', 'Impossibile ripristinare il documento salvato: {error}', 'Não foi possível restaurar o documento guardado: {error}', 'Het opgeslagen document kon niet worden hersteld: {error}'],
  ['The document could not be kept in this browser: {error}', 'Le document n’a pas pu être gardé dans ce navigateur : {error}', 'Das Dokument konnte nicht in diesem Browser behalten werden: {error}', 'No se pudo guardar el documento en este navegador: {error}', 'Impossibile conservare il documento in questo browser: {error}', 'Não foi possível guardar o documento neste navegador: {error}', 'Het document kon niet in deze browser worden bewaard: {error}'],
  ['Clear browser storage', 'Vider le cache du navigateur', 'Browser-Speicher leeren', 'Vaciar el almacenamiento del navegador', 'Svuota la memoria del browser', 'Limpar o armazenamento do navegador', 'Browseropslag wissen'],
  ['Erase the document kept in this browser? The open pages stay on screen.', 'Effacer le document gardé dans ce navigateur ? Les pages ouvertes restent affichées.', 'Das in diesem Browser behaltene Dokument löschen? Die geöffneten Seiten bleiben angezeigt.', '¿Borrar el documento guardado en este navegador? Las páginas abiertas siguen en pantalla.', 'Cancellare il documento conservato in questo browser? Le pagine aperte restano visualizzate.', 'Apagar o documento guardado neste navegador? As páginas abertas continuam no ecrã.', 'Het in deze browser bewaarde document wissen? De geopende pagina’s blijven zichtbaar.'],
  ['Browser storage cleared.', 'Cache du navigateur vidé.', 'Browser-Speicher geleert.', 'Almacenamiento del navegador vaciado.', 'Memoria del browser svuotata.', 'Armazenamento do navegador limpo.', 'Browseropslag gewist.'],
  ['The browser storage could not be cleared: {error}', 'Le cache du navigateur n’a pas pu être vidé : {error}', 'Der Browser-Speicher konnte nicht geleert werden: {error}', 'No se pudo vaciar el almacenamiento del navegador: {error}', 'Impossibile svuotare la memoria del browser: {error}', 'Não foi possível limpar o armazenamento do navegador: {error}', 'De browseropslag kon niet worden gewist: {error}'],
  ['a stored file is missing.', 'un fichier enregistré est manquant.', 'eine gespeicherte Datei fehlt.', 'falta un archivo guardado.', 'manca un file salvato.', 'falta um ficheiro guardado.', 'een opgeslagen bestand ontbreekt.'],
  ['The PDF could not be created: {error}', 'Le PDF n’a pas pu être créé : {error}', 'Das PDF konnte nicht erstellt werden: {error}', 'No se pudo crear el PDF: {error}', 'Impossibile creare il PDF: {error}', 'Não foi possível criar o PDF: {error}', 'De PDF kon niet worden gemaakt: {error}'],
  // Editors
  ['Zoom in', 'Zoom avant', 'Vergrößern', 'Acercar', 'Ingrandisci', 'Ampliar', 'Inzoomen'],
  ['Zoom out', 'Zoom arrière', 'Verkleinern', 'Alejar', 'Riduci', 'Reduzir', 'Uitzoomen'],
  ['Reset zoom', 'Réinitialiser le zoom', 'Zoom zurücksetzen', 'Restablecer el zoom', 'Reimposta lo zoom', 'Repor o zoom', 'Zoom herstellen'],
  ['Show the whole page', 'Voir toute la page', 'Ganze Seite anzeigen', 'Ver toda la página', 'Mostra tutta la pagina', 'Ver a página inteira', 'Hele pagina tonen'],
  ['Enlarge the page area', 'Agrandir la zone de la page', 'Seitenbereich vergrößern', 'Ampliar la zona de la página', 'Ingrandisci l’area della pagina', 'Ampliar a área da página', 'Paginagebied vergroten'],
  ['Straighten page', 'Redresser la page', 'Seite ausrichten', 'Enderezar la página', 'Raddrizza la pagina', 'Endireitar a página', 'Pagina rechtzetten'],
  ['Image placement', 'Placement de l’image', 'Bild platzieren', 'Colocación de la imagen', 'Posizione dell’immagine', 'Posição da imagem', 'Afbeelding plaatsen'],
  ['Text, signature, image', 'Texte, signature, image', 'Text, Unterschrift, Bild', 'Texto, firma, imagen', 'Testo, firma, immagine', 'Texto, assinatura, imagem', 'Tekst, handtekening, afbeelding'],
  ['Content: arrow keys to move, plus and minus to resize', 'Contenu : flèches pour déplacer, plus et moins pour redimensionner', 'Inhalt: Pfeiltasten zum Verschieben, Plus und Minus zum Ändern der Größe', 'Contenido: flechas para mover, más y menos para cambiar el tamaño', 'Contenuto: frecce per spostare, più e meno per ridimensionare', 'Conteúdo: setas para mover, mais e menos para redimensionar', 'Inhoud: pijltjestoetsen om te verplaatsen, plus en min om de grootte te wijzigen'],
  ['+ Text', '+ Texte', '+ Text', '+ Texto', '+ Testo', '+ Texto', '+ Tekst'],
  ['+ Signature', '+ Signature', '+ Unterschrift', '+ Firma', '+ Firma', '+ Assinatura', '+ Handtekening'],
  ['+ Image', '+ Image', '+ Bild', '+ Imagen', '+ Immagine', '+ Imagem', '+ Afbeelding'],
  ['Add an element, then drag it on the page. Tap an element to edit it. Pinch or use + and − to zoom.', 'Ajoutez un élément, puis glissez-le sur la page. Touchez un élément pour le modifier. Pincez ou utilisez + et − pour zoomer.', 'Fügen Sie ein Element hinzu und ziehen Sie es auf der Seite an die gewünschte Stelle. Tippen Sie auf ein Element, um es zu bearbeiten. Zum Zoomen zwei Finger oder + und − verwenden.', 'Añade un elemento y arrástralo por la página. Toca un elemento para modificarlo. Pellizca o usa + y − para ampliar.', 'Aggiungi un elemento, poi trascinalo sulla pagina. Tocca un elemento per modificarlo. Pizzica o usa + e − per ingrandire.', 'Adicione um elemento e arraste-o na página. Toque num elemento para o modificar. Afaste dois dedos ou use + e − para ampliar.', 'Voeg een element toe en sleep het over de pagina. Tik op een element om het te wijzigen. Knijp met twee vingers of gebruik + en − om te zoomen.'],
  ['Text', 'Texte', 'Text', 'Texto', 'Testo', 'Texto', 'Tekst'],
  ['Font', 'Police', 'Schriftart', 'Fuente', 'Carattere', 'Tipo de letra', 'Lettertype'],
  ['Sans serif', 'Sans empattement', 'Serifenlos', 'Sin serifa', 'Senza grazie', 'Sem serifa', 'Schreefloos'],
  ['Serif', 'Avec empattement', 'Mit Serifen', 'Con serifa', 'Con grazie', 'Com serifa', 'Met schreef'],
  ['Monospaced', 'Machine à écrire', 'Schreibmaschine', 'Monoespaciada', 'Monospaziato', 'Monoespaçada', 'Vaste breedte'],
  ['Size (pt)', 'Taille (pt)', 'Größe (pt)', 'Tamaño (pt)', 'Dimensione (pt)', 'Tamanho (pt)', 'Grootte (pt)'],
  ['Colour', 'Couleur', 'Farbe', 'Color', 'Colore', 'Cor', 'Kleur'],
  ['Bold', 'Gras', 'Fett', 'Negrita', 'Grassetto', 'Negrito', 'Vet'],
  ['Transparent white background (scanned signature, stamp)', 'Fond blanc transparent (signature scannée, tampon)', 'Weißer Hintergrund transparent (gescannte Unterschrift, Stempel)', 'Fondo blanco transparente (firma escaneada, sello)', 'Sfondo bianco trasparente (firma scansionata, timbro)', 'Fundo branco transparente (assinatura digitalizada, carimbo)', 'Witte achtergrond doorzichtig (gescande handtekening, stempel)'],
  ['Delete this element', 'Supprimer cet élément', 'Dieses Element löschen', 'Eliminar este elemento', 'Elimina questo elemento', 'Eliminar este elemento', 'Dit element verwijderen'],
  ['Page orientation', 'Orientation de la page', 'Seitenausrichtung', 'Orientación de la página', 'Orientamento della pagina', 'Orientação da página', 'Paginastand'],
  ['Portrait', 'Portrait', 'Hochformat', 'Vertical', 'Verticale', 'Vertical', 'Staand'],
  ['Landscape', 'Paysage', 'Querformat', 'Horizontal', 'Orizzontale', 'Horizontal', 'Liggend'],
  ['Format', 'Format', 'Format', 'Formato', 'Formato', 'Formato', 'Formaat'],
  ['Margin (mm)', 'Marge (mm)', 'Rand (mm)', 'Margen (mm)', 'Margine (mm)', 'Margem (mm)', 'Marge (mm)'],
  ['Straighten (degrees)', 'Redressement (degrés)', 'Neigung (Grad)', 'Inclinación (grados)', 'Inclinazione (gradi)', 'Inclinação (graus)', 'Rechtzetten (graden)'],
  ['Straightening angle', 'Angle de redressement', 'Neigungswinkel', 'Ángulo de inclinación', 'Angolo di inclinazione', 'Ângulo de inclinação', 'Hoek voor rechtzetten'],
  ['Exact angle in degrees', 'Angle exact en degrés', 'Genauer Winkel in Grad', 'Ángulo exacto en grados', 'Angolo esatto in gradi', 'Ângulo exato em graus', 'Exacte hoek in graden'],
  ['Reset to 0°', 'Remettre à 0°', 'Auf 0° setzen', 'Volver a 0°', 'Riporta a 0°', 'Repor a 0°', 'Terug naar 0°'],
  ['Size', 'Taille', 'Größe', 'Tamaño', 'Dimensioni', 'Tamanho', 'Grootte'],
  ['Fit to page', 'Ajuster à la page', 'An Seite anpassen', 'Ajustar a la página', 'Adatta alla pagina', 'Ajustar à página', 'Passend op pagina'],
  ['All the content stays visible', 'Tout le contenu reste visible', 'Der ganze Inhalt bleibt sichtbar', 'Todo el contenido queda visible', 'Tutto il contenuto resta visibile', 'Todo o conteúdo fica visível', 'Alle inhoud blijft zichtbaar'],
  ['Fill page', 'Remplir la page', 'Seite füllen', 'Llenar la página', 'Riempi la pagina', 'Preencher a página', 'Pagina vullen'],
  ['No white corners, the edges are cropped', 'Aucun coin blanc, les bords sont coupés', 'Keine weißen Ecken, die Ränder werden abgeschnitten', 'Sin esquinas blancas, los bordes se recortan', 'Nessun angolo bianco, i bordi vengono tagliati', 'Sem cantos brancos, as margens são cortadas', 'Geen witte hoeken, de randen worden afgesneden'],
  ['Position', 'Position', 'Position', 'Posición', 'Posizione', 'Posição', 'Positie'],
  ['top', 'haut', 'oben', 'arriba', 'in alto', 'em cima', 'boven'],
  ['middle', 'milieu', 'Mitte', 'en medio', 'al centro', 'ao meio', 'midden'],
  ['bottom', 'bas', 'unten', 'abajo', 'in basso', 'em baixo', 'onder'],
  ['left', 'gauche', 'links', 'izquierda', 'a sinistra', 'à esquerda', 'links'],
  ['centre', 'centre', 'zentriert', 'centro', 'centrato', 'centrado', 'gecentreerd'],
  ['right', 'droite', 'rechts', 'derecha', 'a destra', 'à direita', 'rechts'],
  ['Quarter turn', 'Quart de tour', 'Vierteldrehung', 'Cuarto de vuelta', 'Quarto di giro', 'Quarto de volta', 'Kwartslag'],
  ['⟲ Rotate', '⟲ Pivoter', '⟲ Drehen', '⟲ Girar', '⟲ Ruota', '⟲ Rodar', '⟲ Draaien'],
  ['⟳ Rotate', '⟳ Pivoter', '⟳ Drehen', '⟳ Girar', '⟳ Ruota', '⟳ Rodar', '⟳ Draaien'],
  ['Exact values (mm)', 'Valeurs exactes (mm)', 'Genaue Werte (mm)', 'Valores exactos (mm)', 'Valori esatti (mm)', 'Valores exatos (mm)', 'Exacte waarden (mm)'],
  ['Left', 'Gauche', 'Links', 'Izquierda', 'Sinistra', 'Esquerda', 'Links'],
  ['Top', 'Haut', 'Oben', 'Arriba', 'Alto', 'Topo', 'Boven'],
  ['Width', 'Largeur', 'Breite', 'Ancho', 'Larghezza', 'Largura', 'Breedte'],
  ['Height', 'Hauteur', 'Höhe', 'Alto', 'Altezza', 'Altura', 'Hoogte'],
  ['Same format, orientation and margin for all images', 'Même format, orientation et marge pour toutes les images', 'Gleiches Format, gleiche Ausrichtung und gleicher Rand für alle Bilder', 'Mismo formato, orientación y margen para todas las imágenes', 'Stesso formato, orientamento e margine per tutte le immagini', 'Mesmo formato, orientação e margem para todas as imagens', 'Zelfde formaat, stand en marge voor alle afbeeldingen'],
  ['Cancel', 'Annuler', 'Abbrechen', 'Cancelar', 'Annulla', 'Cancelar', 'Annuleren'],
  ['Apply', 'Appliquer', 'Anwenden', 'Aplicar', 'Applica', 'Aplicar', 'Toepassen'],
  // Signature pad
  ['Draw your signature', 'Dessinez votre signature', 'Unterschrift zeichnen', 'Dibuja tu firma', 'Disegna la tua firma', 'Desenhe a sua assinatura', 'Teken je handtekening'],
  ['Signature area', 'Zone de signature', 'Unterschriftsfeld', 'Zona de firma', 'Area della firma', 'Área de assinatura', 'Handtekeningveld'],
  ['Black', 'Noir', 'Schwarz', 'Negro', 'Nero', 'Preto', 'Zwart'],
  ['Blue', 'Bleu', 'Blau', 'Azul', 'Blu', 'Azul', 'Blauw'],
  ['Clear', 'Effacer', 'Löschen', 'Borrar', 'Cancella', 'Limpar', 'Wissen'],
  ['Use previous signature', 'Reprendre la signature précédente', 'Vorherige Unterschrift verwenden', 'Usar la firma anterior', 'Usa la firma precedente', 'Usar a assinatura anterior', 'Vorige handtekening gebruiken'],
  ['Place on page', 'Placer sur la page', 'Auf der Seite platzieren', 'Colocar en la página', 'Inserisci nella pagina', 'Colocar na página', 'Op pagina plaatsen'],
];

const DICT = new Map(TEXTS.map(row => [row[0], row]));
let lang = 'en';
try { // storage can be blocked, for instance for a file opened locally
  const saved = localStorage.getItem('html_pdf.lang');
  if (Object.hasOwn(LANGS, saved)) lang = saved;
} catch { /* the choice is simply not remembered */ }

function t(key, vars = {}) {
  const text = DICT.get(key)?.[Object.keys(LANGS).indexOf(lang)] ?? key;
  return text.replace(/\{(\w+)\}/g, (all, name) => vars[name] ?? all);
}

// Texts written in index.html, remembered in English so they can be translated again at any time.
const pageTexts = [];
function collectTexts() {
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const key = n.data.trim(), raw = n.data;
    if (DICT.has(key)) pageTexts.push(() => { n.data = raw.replace(key, () => t(key)); });
  }
  for (const attr of ['title', 'aria-label'])
    for (const el of document.querySelectorAll(`[${attr}]`)) {
      const key = el.getAttribute(attr);
      if (DICT.has(key)) pageTexts.push(() => el.setAttribute(attr, t(key)));
    }
}
function translatePage() {
  document.documentElement.lang = lang;
  for (const apply of pageTexts) apply();
}
