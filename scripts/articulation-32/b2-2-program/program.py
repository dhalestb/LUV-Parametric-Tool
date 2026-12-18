"""N072 program revision. Run with -B, then run InDesign on Sheet 01 and pass 'package'."""
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED
import pymupdf as fitz

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "b2-2"))
import sheets as layout

ROOT = layout.ROOT
SOURCE = layout.OUT
DEST = SOURCE.with_name("b2-2-program")
WORK = ROOT / "tmp/n072-program"
PACKAGE = WORK / "package"
BOOK = "N072-Studio-Boards.pdf"
ZIP = "N072-Studio-package.zip"
FIRST = layout.NAMES[0]
HEADING = "DESIGN STUDIO     /     ARCHITECTURE, CONSTRUCTION & REAL ESTATE     /     1/8 IN = 1 FT"
EVENING = [
    "In the evening, the studio", "opens for public reviews.",
    "Visitors gather at the", "worktables by the bay",
    "windows to discuss drawings", "with the design team.",
]
CLIENTS = [
    "Architects, contractors and developers review drawings and material samples with clients.",
    "The passage to Exit N4 narrows at the corner of the glass consultation room.",
]


class ProgramBoard(layout.Board):
    """Keep the B2.2 composition, using the packaged graphics and three live frames."""
    def text(self, x, y, s, *args, **kwargs):
        # MuPDF encodes the two gold labels on the same baseline as one run.
        # Compensate its accumulated Arial advance in PDF only. The live IDML
        # frame remains at 1040 pt, matching the original B2.2 spread.
        if s.startswith("MEZZANINE     /"):
            x += 0.33
        return super().text(x, y, s, *args, **kwargs)

    def put_text(self, x, y, s, *args, **kwargs):
        if s.startswith("WORK AND CONSULTATION"):
            s = HEADING
        return super().put_text(x, y, s, *args, **kwargs)

    def put_para(self, x, y, w, s, style="Body"):
        if s.startswith("For evening reviews"):
            return self.put_lines(x, y, EVENING, style, width=w + 2)
        if s.startswith("Glass screens"):
            return self.put_lines(x, y, CLIENTS, style, width=w + 2)
        return super().put_para(x, y, w, s, style)

    def image(self, path, x, y, w=None, h=None, crop=None):
        return layout.S.Sheet.image(self, layout.LINKS / path.name, x, y, w, h, crop)

    def diagram(self, key, x, y, w, h, draw):
        path = layout.LINKS / f"{self.name}-{key}.pdf"
        with fitz.open(path) as diagram:
            self.page.show_pdf_page(fitz.Rect(x, y, x + w, y + h), diagram, 0)
        self.items.append(dict(t="link", kind="pdf", path=path, x=x, y=y, w=w, h=h,
                               nat=(w, h), scale=1.0, off=(0, 0), layer="Illustrations"))
        self.links.append(dict(file=path.relative_to(ROOT).as_posix(), vector=True,
                               placedIn=[round(w / 72, 3), round(h / 72, 3)]))


def export():
    layout.PKG = PACKAGE
    layout.LINKS = PACKAGE / "Links"
    layout.EXP = DEST / "sheets"
    layout.S.TMP = WORK / "scratch"
    for folder in (layout.LINKS, layout.EXP, layout.S.TMP):
        folder.mkdir(parents=True, exist_ok=True)
    with ZipFile(SOURCE / ZIP) as original:
        for name in original.namelist():
            relative = Path(name).relative_to("N072-Studio")
            if relative.stem == FIRST:
                continue
            data = original.read(name)
            if relative.name == "Readme.txt":
                data = b"N072 program revision. Sheet 01 covers the Client C design studio. Sheets 02 and 03 are unchanged.\n" + data
            (PACKAGE / relative).write_bytes(data)
    layout.Board = ProgramBoard
    board = layout.sheet1()
    frames = [item for item in board.items if item["t"] == "text"]
    for lines in ([HEADING], EVENING, CLIENTS):
        assert sum([row[0][0] for row in f["lines"]] == lines for f in frames) == 1
    result = board.write()
    assert all(result["report"]["checks"].values()), result["report"]["checks"]
    layout.S.packet([result["pdf"]] + [SOURCE / "sheets" / (n + ".pdf")
                                       for n in layout.NAMES[1:]], layout.EXP / BOOK)
    print(result["report"]["checks"])


def package():
    assert (PACKAGE / (FIRST + ".indd")).stat().st_mtime >= (PACKAGE / (FIRST + ".idml")).stat().st_mtime
    with ZipFile(SOURCE / ZIP) as original, ZipFile(DEST / ZIP, "w", ZIP_DEFLATED) as revised:
        for name in original.namelist():
            path = PACKAGE / Path(name).relative_to("N072-Studio")
            if path.stem != FIRST and path.name != "Readme.txt":
                assert original.read(name) == path.read_bytes(), name
            revised.write(path, name)
    with ZipFile(DEST / ZIP) as revised:
        assert revised.testzip() is None
        revised.extractall(WORK / "readback")


if __name__ == "__main__":
    package() if sys.argv[1:] == ["package"] else export()

