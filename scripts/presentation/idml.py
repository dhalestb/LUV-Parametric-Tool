"""Editable InDesign package (IDML) written from a Sheet's records.

Text frames carry live text in named paragraph styles, colours are document swatches, illustrations are linked (not embedded)
rectangles pointing at the PNG renders and vector diagram PDFs already on disk. Open in InDesign (CS6 or later), check the
Links panel, then File > Save As to obtain the native INDD (indesign/finish-package.jsx does both)."""
import os, zipfile
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr
import sheet as S

NS = 'xmlns:idPkg="http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging" DOMVersion="8.0"'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
LAYERS = ['Background', 'Illustrations', 'Text', 'Title and footer']

def cname(h):
    h = h.upper(); extra = {v.upper(): k for k, v in S.STD['extraColors'].items()}
    return extra[h] if h in extra else 'Interface ' + h[1:]
def cref(h): return 'Color/' + cname(h)
def uri(path):
    """Absolute file URI as InDesign stores it. Under the Linux mount the Windows location from standards.json is used."""
    p = Path(path).resolve()
    if os.name == 'nt': return 'file:' + str(p).replace('\\', '/').replace(' ', '%20')
    root = os.environ.get('INTERFACE_WINDOWS_ROOT', S.STD['windowsRoot'])
    return 'file:' + (root + '/' + str(p.relative_to(S.ROOT)).replace(os.sep, '/')).replace(' ', '%20')

def box(w, h, open_=False, pts=None):
    pts = pts or [(0, 0), (0, h), (w, h), (w, 0)]
    return '<Properties><PathGeometry><GeometryPathType PathOpen="%s"><PathPointArray>%s</PathPointArray></GeometryPathType></PathGeometry></Properties>' % (
        'true' if open_ else 'false', ''.join('<PathPointType Anchor="%g %g" LeftDirection="%g %g" RightDirection="%g %g"/>' % (x, y, x, y, x, y) for x, y in pts))

def graphic(colors):
    out = [HEAD, '<idPkg:Graphic %s>' % NS,
           '<Color Self="Color/Black" Model="Process" Space="CMYK" ColorValue="0 0 0 100" ColorOverride="Specialblack" Name="Black" ColorEditable="false" ColorRemovable="false" Visible="true"/>',
           '<Color Self="Color/Paper" Model="Process" Space="CMYK" ColorValue="0 0 0 0" ColorOverride="Specialpaper" Name="Paper" ColorEditable="true" ColorRemovable="false" Visible="true"/>',
           '<Color Self="Color/Registration" Model="Registration" Space="CMYK" ColorValue="100 100 100 100" ColorOverride="Specialregistration" Name="Registration" ColorEditable="false" ColorRemovable="false" Visible="true"/>']
    for h in colors:
        if cname(h) == 'Black': h2 = 'Color/Interface Black'; out.append('<Color Self="%s" Model="Process" Space="RGB" ColorValue="0 0 0" Name="Interface Black" ColorEditable="true" ColorRemovable="true" Visible="true"/>' % h2); continue
        out.append('<Color Self="%s" Model="Process" Space="RGB" ColorValue="%d %d %d" Name="%s" ColorEditable="true" ColorRemovable="true" Visible="true"/>' % (cref(h), int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), cname(h)))
    out += ['<Swatch Self="Swatch/None" Name="None" ColorEditable="false" ColorRemovable="false" Visible="true"/>',
            '<StrokeStyle Self="StrokeStyle/$ID/Solid" Name="$ID/Solid"/>', '</idPkg:Graphic>']
    return ''.join(out)

def styles(fmt):
    t, f = fmt['title'], fmt['footer']; ps = []
    def one(name, font, style, size, lead, col, extra=''):
        return ('<ParagraphStyle Self="ParagraphStyle/%s" Name="%s" Imported="false" FontStyle="%s" PointSize="%g" FillColor="%s" KerningMethod="$ID/Metrics" Tracking="0" Hyphenation="false" Justification="LeftAlign" %s>'
                '<Properties><BasedOn type="string">$ID/[No paragraph style]</BasedOn><AppliedFont type="string">%s</AppliedFont><Leading type="unit">%g</Leading></Properties></ParagraphStyle>') % (name, name, style, size, col, extra, font, lead)
    ps.append(one('Title', t['font'], 'Regular', t['sizePt'], t['sizePt'] * 1.2, cref(t['restColor'])))
    ps.append(one('Footer', f['font'], 'Regular', f['sizePt'], f['sizePt'] * 1.2, 'Swatch/None', 'StrokeColor="%s" StrokeWeight="%g"' % (cref(f['color']), f['strokeWidthPt'])))
    for name, st in S.STD['styles'].items(): ps.append(one(name, st['font'], st['style'], st['sizePt'], st['leadingPt'], cref(st['color'])))
    return ''.join([HEAD, '<idPkg:Styles %s>' % NS,
        '<RootCharacterStyleGroup Self="rcs"><CharacterStyle Self="CharacterStyle/$ID/[No character style]" Imported="false" Name="$ID/[No character style]"/></RootCharacterStyleGroup>',
        '<RootParagraphStyleGroup Self="rps"><ParagraphStyle Self="ParagraphStyle/$ID/[No paragraph style]" Name="$ID/[No paragraph style]" Imported="false" FillColor="Color/Black" FontStyle="Regular" PointSize="12"><Properties><AppliedFont type="string">Arial</AppliedFont><Leading type="enumeration">Auto</Leading></Properties></ParagraphStyle>',
        ''.join(ps), '</RootParagraphStyleGroup>',
        '<RootObjectStyleGroup Self="ros"><ObjectStyle Self="ObjectStyle/$ID/[None]" Name="$ID/[None]" FillColor="Swatch/None" StrokeColor="Swatch/None" StrokeWeight="0"/></RootObjectStyleGroup>',
        '</idPkg:Styles>'])

def write(sh, path):
    fmt = sh.fmt; W, H = fmt['widthPt'], fmt['heightPt']; uid = [0]; stories = []; body = []
    def nid(p='u'):
        uid[0] += 1; return '%s%x' % (p, 0x100 + uid[0])
    colors = list(S.STD['palette']) + list(S.STD['extraColors'].values())
    common = 'AppliedObjectStyle="ObjectStyle/$ID/[None]" Visible="true" Locked="false"'
    at = lambda x, y: 'ItemTransform="1 0 0 1 %g %g"' % (x, y - H / 2)      # page origin sits at (0, -H/2) of the spread
    body.append('<Rectangle Self="%s" Name="Black background" ContentType="Unassigned" ItemLayer="uLayer0" %s FillColor="Color/Interface Black" StrokeColor="Swatch/None" StrokeWeight="0" %s>%s</Rectangle>' % (nid(), common, at(0, 0), box(W, H)))
    for it in sh.items:
        layer = 'uLayer%d' % LAYERS.index(it['layer'])
        if it['t'] == 'text':
            sid = nid('st'); just = {0: 'LeftAlign', 1: 'CenterAlign', 2: 'RightAlign'}[it['align']]; rng = []
            for i, line in enumerate(it['lines']):
                for j, (txt, col) in enumerate(line):
                    paint = ('StrokeColor="%s" FillColor="Swatch/None"' % cref(col)) if it['style'] == 'Footer' else 'FillColor="%s"' % cref(col)
                    br = '<Br/>' if (j == len(line) - 1 and i < len(it['lines']) - 1) else ''
                    rng.append('<CharacterStyleRange AppliedCharacterStyle="CharacterStyle/$ID/[No character style]" %s><Content>%s</Content>%s</CharacterStyleRange>' % (paint, escape(txt), br))
            stories.append((sid, ''.join([HEAD, '<idPkg:Story %s><Story Self="%s" AppliedTOCStyle="n" TrackChanges="false" StoryTitle="$ID/" AppliedNamedGrid="n">' % (NS, sid),
                '<StoryPreference OpticalMarginAlignment="false" OpticalMarginSize="12" FrameType="TextFrameType" StoryOrientation="Horizontal" StoryDirection="LeftToRightDirection"/>',
                '<ParagraphStyleRange AppliedParagraphStyle="ParagraphStyle/%s" Justification="%s">%s</ParagraphStyleRange></Story></idPkg:Story>' % (it['style'], just, ''.join(rng))])))
            body.append('<TextFrame Self="%s" ParentStory="%s" PreviousTextFrame="n" NextTextFrame="n" ContentType="TextType" ItemLayer="%s" %s FillColor="Swatch/None" StrokeColor="Swatch/None" StrokeWeight="0" %s>%s'
                        '<TextFramePreference TextColumnCount="1" FirstBaselineOffset="FixedHeight" MinimumFirstBaselineOffset="%g" AutoSizingType="Off" VerticalJustification="TopAlign"><Properties><InsetSpacing type="list"><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem><ListItem type="unit">0</ListItem></InsetSpacing></Properties></TextFramePreference></TextFrame>'
                        % (nid(), sid, layer, common, at(it['x'], it['y']), box(it['w'], it['h']), it['base']))
        elif it['t'] == 'line':
            body.append('<GraphicLine Self="%s" ContentType="Unassigned" ItemLayer="%s" %s FillColor="Swatch/None" StrokeColor="%s" StrokeWeight="%g" %s>%s</GraphicLine>'
                        % (nid(), layer, common, cref(it['color']), it['weight'], at(it['x0'], it['y0']), box(0, 0, True, [(0, 0), (it['x1'] - it['x0'], it['y1'] - it['y0'])])))
        elif it['t'] == 'link':
            nw, nh = it['nat']; s = it['scale']; ox, oy = it['off']; tag = 'PDF' if it['kind'] == 'pdf' else 'Image'
            extra = '<PDFAttribute PageNumber="1" PDFCrop="CropMedia" TransparentBackground="true"/>' if tag == 'PDF' else ''
            body.append('<Rectangle Self="%s" Name=%s ContentType="GraphicType" ItemLayer="%s" %s FillColor="Swatch/None" StrokeColor="Swatch/None" StrokeWeight="0" %s>%s'
                        '<%s Self="%s" ItemTransform="%.8g 0 0 %.8g %.8g %.8g"><Properties><GraphicBounds Left="0" Top="0" Right="%.8g" Bottom="%.8g"/></Properties>%s'
                        '<Link Self="%s" LinkResourceURI=%s/></%s></Rectangle>'
                        % (nid(), quoteattr(Path(it['path']).name), layer, common, at(it['x'], it['y']), box(it['w'], it['h']), tag, nid(), s, s, ox, oy, nw, nh, extra, nid(), quoteattr(uri(it['path'])), tag))
    spread = ''.join([HEAD, '<idPkg:Spread %s><Spread Self="sp1" PageCount="1" BindingLocation="0" AllowPageShuffle="true" ShowMasterItems="true" ItemTransform="1 0 0 1 0 0" FlattenerOverride="Default">' % NS,
        '<Page Self="pg1" Name="1" AppliedMaster="n" GeometricBounds="0 0 %g %g" ItemTransform="1 0 0 1 0 %g" MasterPageTransform="1 0 0 1 0 0" UseMasterGrid="true"><Properties><PageColor type="enumeration">UseMasterColor</PageColor></Properties>'
        '<MarginPreference ColumnCount="1" ColumnGutter="12" Top="%g" Bottom="%g" Left="%g" Right="%g" ColumnDirection="Horizontal" ColumnsPositions="0 %g"/></Page>' % (H, W, -H / 2, fmt['marginPt'], fmt['marginPt'], fmt['marginPt'], fmt['marginPt'], W - 2 * fmt['marginPt']),
        ''.join(body), '</Spread></idPkg:Spread>'])
    prefs = ''.join([HEAD, '<idPkg:Preferences %s>' % NS,
        '<DocumentPreference PageHeight="%g" PageWidth="%g" PagesPerDocument="1" FacingPages="false" DocumentBleedTopOffset="0" DocumentBleedBottomOffset="0" DocumentBleedInsideOrLeftOffset="0" DocumentBleedOutsideOrRightOffset="0" ColumnGuideLocked="true" PageBinding="LeftToRight" Intent="PrintIntent"/>' % (H, W),
        '<MarginPreference ColumnCount="1" ColumnGutter="12" Top="%g" Bottom="%g" Left="%g" Right="%g" ColumnDirection="Horizontal"/>' % ((fmt['marginPt'],) * 4),
        '<ViewPreference HorizontalMeasurementUnits="Points" VerticalMeasurementUnits="Points" RulerOrigin="PageOrigin"/>',
        '<TransparencyPreference BlendingSpace="RGB"/>', '</idPkg:Preferences>'])
    design = ''.join([HEAD, '<?aid style="50" type="document" readerVersion="6.0" featureSet="257" product="8.0(370)" ?>\n',
        '<Document %s Self="d" StoryList="%s" ZeroPoint="0 0" ActiveLayer="uLayer2" CMYKProfile="$ID/" RGBProfile="sRGB IEC61966-2.1" SolidColorIntent="UseColorSettings" AfterBlendingIntent="UseColorSettings" DefaultImageIntent="UseColorSettings" RGBPolicy="PreserveEmbeddedProfiles" CMYKPolicy="CombinationOfPreserveAndSafeCmyk" AccurateLABSpots="false">' % (NS, ' '.join(s for s, _ in stories)),
        '<idPkg:Graphic src="Resources/Graphic.xml"/><idPkg:Fonts src="Resources/Fonts.xml"/><idPkg:Styles src="Resources/Styles.xml"/><idPkg:Preferences src="Resources/Preferences.xml"/>',
        ''.join('<Layer Self="uLayer%d" Name="%s" Visible="true" Locked="false" IgnoreWrap="false" ShowGuides="true" LockGuides="false" UI="true" Expendable="true" Printable="true"><Properties><LayerColor type="enumeration">%s</LayerColor></Properties></Layer>' % (i, n, c) for i, (n, c) in enumerate(zip(LAYERS, ['Gray', 'LightBlue', 'Gold', 'Red']))),
        '<idPkg:Spread src="Spreads/Spread_sp1.xml"/>', ''.join('<idPkg:Story src="Stories/Story_%s.xml"/>' % s for s, _ in stories), '</Document>'])
    fonts_xml = HEAD + '<idPkg:Fonts %s></idPkg:Fonts>' % NS
    t = S.TMP / Path(path).name
    with zipfile.ZipFile(t, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/vnd.adobe.indesign-idml-package', zipfile.ZIP_STORED)
        def add(n, s): z.writestr(n, s.encode('utf-8'), zipfile.ZIP_DEFLATED)
        add('designmap.xml', design); add('META-INF/container.xml', HEAD + '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="designmap.xml" media-type="text/xml"/></rootfiles></container>')
        add('Resources/Graphic.xml', graphic(colors)); add('Resources/Fonts.xml', fonts_xml); add('Resources/Styles.xml', styles(fmt)); add('Resources/Preferences.xml', prefs); add('Spreads/Spread_sp1.xml', spread)
        for sid, xml in stories: add('Stories/Story_%s.xml' % sid, xml)
    return S.put(t, Path(path))
