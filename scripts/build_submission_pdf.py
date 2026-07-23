#!/usr/bin/env python3
"""Build the NextPlay assessment submission PDF from its Markdown source.

The generator intentionally keeps the assessment narrative in
``docs/submission_content.md`` so the PDF can be rebuilt after documentation or
schema changes without duplicating content in Python.
"""

from __future__ import annotations

import argparse
import html
import re
import textwrap
from pathlib import Path
from typing import Sequence

from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    CondPageBreak,
    Flowable,
    KeepTogether,
    LongTable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


PAGE_WIDTH, PAGE_HEIGHT = LETTER
MARGIN = inch
CONTENT_WIDTH = PAGE_WIDTH - (2 * MARGIN)

NAVY = HexColor("#0B2545")
BLUE = HexColor("#2E74B5")
DARK_BLUE = HexColor("#1F4D78")
TEAL = HexColor("#247B7B")
INK = HexColor("#172235")
MUTED = HexColor("#5B6777")
LIGHT_MUTED = HexColor("#7C8796")
BORDER = HexColor("#D7E0EA")
PALE_BLUE = HexColor("#EDF4FA")
PALE_GRAY = HexColor("#F5F7FA")
BASE_FONT = "Helvetica"
BASE_FONT_BOLD = "Helvetica-Bold"
MONO_FONT = "Courier"


def sanitize_text(value: str) -> str:
    """Normalize glyphs that are unreliable in the built-in PDF fonts."""

    replacements = {
        "\u2010": "-",
        "\u2011": "-",
        "\u2012": "-",
        "\u2013": "-",
        "\u2014": "-",
        "\u2212": "-",
        "\u2192": "->",
        "\u2190": "<-",
        "\u21d2": "=>",
        "\u2026": "...",
        "\u00a0": " ",
        "\u2502": "|",
        "\u251c": "|",
        "\u2514": "`",
        "\u2500": "-",
        "\u25bc": "v",
    }
    for source, target in replacements.items():
        value = value.replace(source, target)
    return value


INLINE_TOKEN = re.compile(
    r"(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|(?<!\*)\*[^*]+\*(?!\*))"
)


def inline_markup(value: str) -> str:
    """Convert the small Markdown subset used by the submission into RML."""

    value = sanitize_text(value)
    parts: list[str] = []
    cursor = 0
    for match in INLINE_TOKEN.finditer(value):
        parts.append(html.escape(value[cursor : match.start()]))
        token = match.group(0)
        link = re.fullmatch(r"\[([^\]]+)\]\(([^)]+)\)", token)
        if link:
            label = html.escape(link.group(1))
            href = html.escape(link.group(2), quote=True)
            parts.append(
                f'<link href="{href}" color="#2E74B5"><u>{label}</u></link>'
            )
        elif token.startswith("**"):
            parts.append(f"<b>{html.escape(token[2:-2])}</b>")
        elif token.startswith("`"):
            code = html.escape(token[1:-1])
            parts.append(
                f'<font name="{MONO_FONT}" size="8.7" color="#1F4D78">{code}</font>'
            )
        elif token.startswith("*"):
            parts.append(f"<i>{html.escape(token[1:-1])}</i>")
        cursor = match.end()
    parts.append(html.escape(value[cursor:]))
    return "".join(parts)


def make_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "body": ParagraphStyle(
            "SubmissionBody",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=10.2,
            leading=13.1,
            textColor=INK,
            spaceAfter=6,
            allowWidows=0,
            allowOrphans=0,
        ),
        "h1": ParagraphStyle(
            "SubmissionH1",
            parent=base["Heading1"],
            fontName=BASE_FONT_BOLD,
            fontSize=16,
            leading=19,
            textColor=BLUE,
            spaceBefore=16,
            spaceAfter=8,
            keepWithNext=True,
        ),
        "h2": ParagraphStyle(
            "SubmissionH2",
            parent=base["Heading2"],
            fontName=BASE_FONT_BOLD,
            fontSize=13,
            leading=16,
            textColor=BLUE,
            spaceBefore=12,
            spaceAfter=6,
            keepWithNext=True,
        ),
        "h3": ParagraphStyle(
            "SubmissionH3",
            parent=base["Heading3"],
            fontName=BASE_FONT_BOLD,
            fontSize=11.5,
            leading=14,
            textColor=DARK_BLUE,
            spaceBefore=8,
            spaceAfter=4,
            keepWithNext=True,
        ),
        "bullet": ParagraphStyle(
            "SubmissionBullet",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=10.1,
            leading=12.8,
            textColor=INK,
            leftIndent=0.28 * inch,
            firstLineIndent=-0.16 * inch,
            bulletIndent=0.06 * inch,
            spaceAfter=4,
            allowWidows=0,
            allowOrphans=0,
        ),
        "number": ParagraphStyle(
            "SubmissionNumber",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=10.1,
            leading=12.8,
            textColor=INK,
            leftIndent=0.31 * inch,
            firstLineIndent=-0.24 * inch,
            spaceAfter=4,
            allowWidows=0,
            allowOrphans=0,
        ),
        "table_head": ParagraphStyle(
            "SubmissionTableHead",
            parent=base["BodyText"],
            fontName=BASE_FONT_BOLD,
            fontSize=8.3,
            leading=10.2,
            textColor=NAVY,
            spaceAfter=0,
        ),
        "table_cell": ParagraphStyle(
            "SubmissionTableCell",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=8.1,
            leading=10.1,
            textColor=INK,
            spaceAfter=0,
            allowWidows=0,
            allowOrphans=0,
        ),
        "kicker": ParagraphStyle(
            "SubmissionKicker",
            parent=base["BodyText"],
            fontName=BASE_FONT_BOLD,
            fontSize=8.5,
            leading=10,
            textColor=TEAL,
            spaceAfter=5,
            tracking=0.8,
        ),
        "title": ParagraphStyle(
            "SubmissionTitle",
            parent=base["Title"],
            fontName=BASE_FONT_BOLD,
            fontSize=25,
            leading=28,
            textColor=NAVY,
            spaceAfter=4,
            alignment=TA_LEFT,
        ),
        "subtitle": ParagraphStyle(
            "SubmissionSubtitle",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=13.5,
            leading=17,
            textColor=MUTED,
            spaceAfter=15,
        ),
        "meta_label": ParagraphStyle(
            "SubmissionMetaLabel",
            parent=base["BodyText"],
            fontName=BASE_FONT_BOLD,
            fontSize=8.2,
            leading=10.5,
            textColor=LIGHT_MUTED,
            spaceAfter=0,
        ),
        "meta_value": ParagraphStyle(
            "SubmissionMetaValue",
            parent=base["BodyText"],
            fontName=BASE_FONT,
            fontSize=9.2,
            leading=11.3,
            textColor=INK,
            spaceAfter=0,
        ),
    }


class CodeBlock(Flowable):
    """A splittable, padded code panel with deterministic line wrapping."""

    def __init__(
        self,
        text: str | None = None,
        *,
        lines: Sequence[str] | None = None,
        font_size: float = 7.7,
    ) -> None:
        super().__init__()
        if text is None and lines is None:
            raise ValueError("CodeBlock requires text or lines")
        self.raw_lines = (
            [sanitize_text(line).replace("\t", "    ") for line in text.splitlines()]
            if text is not None
            else list(lines or [])
        )
        self.font_size = font_size
        self.leading = font_size * 1.36
        self.pad_x = 9
        self.pad_y = 8
        self._wrapped_lines: list[str] = []

    def _wrap_lines(self, avail_width: float) -> list[str]:
        char_width = max(stringWidth("M", MONO_FONT, self.font_size), 1)
        max_chars = max(int((avail_width - (2 * self.pad_x)) / char_width), 24)
        wrapped: list[str] = []
        for raw in self.raw_lines:
            if not raw:
                wrapped.append("")
                continue
            indent = len(raw) - len(raw.lstrip(" "))
            subsequent = " " * min(indent, 12)
            segments = textwrap.wrap(
                raw,
                width=max_chars,
                subsequent_indent=subsequent,
                replace_whitespace=False,
                drop_whitespace=False,
                break_long_words=True,
                break_on_hyphens=False,
            )
            wrapped.extend(segment.rstrip() for segment in (segments or [""]))
        return wrapped

    def wrap(self, avail_width: float, avail_height: float) -> tuple[float, float]:
        self.width = avail_width
        self._wrapped_lines = self._wrap_lines(avail_width)
        self.height = (2 * self.pad_y) + (len(self._wrapped_lines) * self.leading)
        return self.width, self.height

    def split(self, avail_width: float, avail_height: float) -> list[Flowable]:
        lines = self._wrap_lines(avail_width)
        capacity = int((avail_height - (2 * self.pad_y)) // self.leading)
        if capacity <= 1 or capacity >= len(lines):
            return []
        return [
            CodeBlock(lines=lines[:capacity], font_size=self.font_size),
            CodeBlock(lines=lines[capacity:], font_size=self.font_size),
        ]

    def draw(self) -> None:
        self.canv.saveState()
        self.canv.setFillColor(PALE_GRAY)
        self.canv.setStrokeColor(BORDER)
        self.canv.setLineWidth(0.6)
        self.canv.roundRect(0, 0, self.width, self.height, 4, fill=1, stroke=1)
        self.canv.setFillColor(DARK_BLUE)
        self.canv.setFont(MONO_FONT, self.font_size)
        y = self.height - self.pad_y - self.font_size
        for line in self._wrapped_lines:
            self.canv.drawString(self.pad_x, y, line)
            y -= self.leading
        self.canv.restoreState()


class NumberedCanvas(canvas.Canvas):
    """Canvas that adds a polished running header and Page X of Y footer."""

    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict] = []

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_furniture(total_pages)
            super().showPage()
        super().save()

    def _draw_furniture(self, total_pages: int) -> None:
        self.saveState()
        self.setStrokeColor(BORDER)
        self.setLineWidth(0.55)

        header_y = PAGE_HEIGHT - 0.57 * inch
        self.setFont(BASE_FONT_BOLD, 7.5)
        self.setFillColor(NAVY)
        self.drawString(
            MARGIN,
            header_y,
            "NEXTPLAY KANBAN  /  TECHNICAL SUBMISSION",
        )
        self.setFont(BASE_FONT, 7.5)
        self.setFillColor(MUTED)
        right = "YASH PONNAGANTI"
        self.drawRightString(PAGE_WIDTH - MARGIN, header_y, right)
        self.line(
            MARGIN,
            PAGE_HEIGHT - 0.64 * inch,
            PAGE_WIDTH - MARGIN,
            PAGE_HEIGHT - 0.64 * inch,
        )

        footer_y = 0.48 * inch
        self.line(MARGIN, 0.62 * inch, PAGE_WIDTH - MARGIN, 0.62 * inch)
        self.setFont(BASE_FONT, 7.5)
        self.setFillColor(MUTED)
        self.drawString(MARGIN, footer_y, "Software Development Assessment")
        self.drawRightString(
            PAGE_WIDTH - MARGIN,
            footer_y,
            f"Page {self._pageNumber} of {total_pages}",
        )
        self.restoreState()


def split_table_row(line: str) -> list[str]:
    stripped = line.strip().strip("|")
    return [cell.strip() for cell in stripped.split("|")]


def is_table_separator(line: str) -> bool:
    cells = split_table_row(line)
    return bool(cells) and all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells)


def table_widths(rows: Sequence[Sequence[str]], total: float = CONTENT_WIDTH) -> list[float]:
    columns = len(rows[0])
    scores: list[float] = []
    for col in range(columns):
        values = [sanitize_text(row[col]) for row in rows if col < len(row)]
        longest = max((len(re.sub(r"[*`\[\]()]|https?://\S+", "", v)) for v in values), default=8)
        average = sum(len(v) for v in values) / max(len(values), 1)
        scores.append(max(8, min(42, (0.65 * longest) + (0.35 * average))))

    if columns == 2:
        scores[0] = min(scores[0], 21)
    elif columns >= 4:
        scores = [min(score, 24) for score in scores]

    minimums = [0.78 * inch if columns >= 4 else 0.95 * inch] * columns
    remaining = total - sum(minimums)
    score_total = sum(scores)
    widths = [minimums[i] + remaining * (scores[i] / score_total) for i in range(columns)]

    # Keep a compact key column compact for label/detail tables.
    if columns == 2 and widths[0] > 1.8 * inch:
        reclaimed = widths[0] - (1.8 * inch)
        widths[0] -= reclaimed
        widths[1] += reclaimed
    return widths


def build_table(rows: Sequence[Sequence[str]], styles: dict[str, ParagraphStyle]) -> LongTable:
    column_count = len(rows[0])
    normalized = [
        list(row[:column_count]) + [""] * max(0, column_count - len(row))
        for row in rows
    ]
    table_data: list[list[Paragraph]] = []
    for row_index, row in enumerate(normalized):
        style = styles["table_head"] if row_index == 0 else styles["table_cell"]
        table_data.append([Paragraph(inline_markup(cell), style) for cell in row])

    table = LongTable(
        table_data,
        colWidths=table_widths(normalized),
        repeatRows=1,
        hAlign="LEFT",
        splitByRow=1,
        spaceBefore=4,
        spaceAfter=9,
    )
    commands: list[tuple] = [
        ("BACKGROUND", (0, 0), (-1, 0), PALE_BLUE),
        ("TEXTCOLOR", (0, 0), (-1, 0), NAVY),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("GRID", (0, 0), (-1, -1), 0.45, BORDER),
        ("LINEBELOW", (0, 0), (-1, 0), 0.9, BLUE),
    ]
    for row_index in range(1, len(table_data)):
        if row_index % 2 == 0:
            commands.append(("BACKGROUND", (0, row_index), (-1, row_index), PALE_GRAY))
    table.setStyle(TableStyle(commands))
    return table


def parse_frontmatter(lines: Sequence[str]) -> tuple[str, dict[str, str], int]:
    title = "NextPlay Kanban - Technical Submission"
    metadata: dict[str, str] = {}
    body_start = 0
    if lines and lines[0].startswith("# "):
        title = sanitize_text(lines[0][2:].strip())
        body_start = 1

    for index in range(body_start, len(lines)):
        line = lines[index].strip()
        if line.startswith("## "):
            body_start = index
            break
        match = re.fullmatch(r"\*\*([^:]+):\*\*\s*(.*)", line)
        if match:
            metadata[match.group(1).strip().lower()] = match.group(2).strip()
    return title, metadata, body_start


def build_masthead(
    source_title: str,
    metadata: dict[str, str],
    styles: dict[str, ParagraphStyle],
) -> list[Flowable]:
    project_name, _, source_subtitle = source_title.partition(" - ")
    subtitle = source_subtitle or "Technical Submission"

    flowables: list[Flowable] = [
        Spacer(1, 12),
        Paragraph("SOFTWARE DEVELOPMENT ASSESSMENT", styles["kicker"]),
        Paragraph(inline_markup(project_name.upper()), styles["title"]),
        Paragraph(inline_markup(subtitle), styles["subtitle"]),
    ]

    meta_rows: list[list[Paragraph]] = []
    labels = [
        ("Candidate", metadata.get("candidate", "Yash Ponnaganti")),
        ("Live application", metadata.get("live application", "")),
        ("GitHub repository", metadata.get("github repository", "")),
    ]
    for label, value in labels:
        meta_rows.append(
            [
                Paragraph(label.upper(), styles["meta_label"]),
                Paragraph(inline_markup(value), styles["meta_value"]),
            ]
        )
    meta_table = Table(
        meta_rows,
        colWidths=[1.18 * inch, CONTENT_WIDTH - 1.18 * inch],
        hAlign="LEFT",
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), PALE_GRAY),
                ("BOX", (0, 0), (-1, -1), 0.7, BORDER),
                ("LINEBEFORE", (0, 0), (0, -1), 3, BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    flowables.extend([meta_table, Spacer(1, 10)])
    return flowables


def flush_paragraph(buffer: list[str], story: list[Flowable], style: ParagraphStyle) -> None:
    if not buffer:
        return
    text = " ".join(part.strip() for part in buffer if part.strip())
    if text:
        story.append(Paragraph(inline_markup(text), style))
    buffer.clear()


def markdown_to_story(
    markdown: str,
    styles: dict[str, ParagraphStyle],
) -> list[Flowable]:
    lines = markdown.splitlines()
    source_title, metadata, body_start = parse_frontmatter(lines)
    story = build_masthead(source_title, metadata, styles)
    buffer: list[str] = []
    index = body_start

    while index < len(lines):
        raw_line = lines[index]
        line = raw_line.strip()

        if not line:
            flush_paragraph(buffer, story, styles["body"])
            index += 1
            continue

        if line.startswith("```"):
            flush_paragraph(buffer, story, styles["body"])
            code_lines: list[str] = []
            index += 1
            while index < len(lines) and not lines[index].strip().startswith("```"):
                code_lines.append(lines[index])
                index += 1
            story.extend([CodeBlock("\n".join(code_lines)), Spacer(1, 8)])
            index += 1
            continue

        if (
            "|" in line
            and index + 1 < len(lines)
            and is_table_separator(lines[index + 1])
        ):
            flush_paragraph(buffer, story, styles["body"])
            rows = [split_table_row(raw_line)]
            index += 2
            while index < len(lines) and "|" in lines[index] and lines[index].strip():
                rows.append(split_table_row(lines[index]))
                index += 1
            story.append(build_table(rows, styles))
            continue

        heading = re.fullmatch(r"(#{1,3})\s+(.+)", line)
        if heading:
            flush_paragraph(buffer, story, styles["body"])
            level = len(heading.group(1))
            if level == 1:
                index += 1
                continue
            if level == 2:
                story.append(CondPageBreak(1.45 * inch))
                style = styles["h1"]
            else:
                style = styles["h2"]
            story.append(Paragraph(inline_markup(heading.group(2)), style))
            index += 1
            continue

        bullet = re.fullmatch(r"[-*]\s+(.+)", line)
        if bullet:
            flush_paragraph(buffer, story, styles["body"])
            bullet_items: list[Flowable] = []
            while index < len(lines):
                item = re.fullmatch(r"[-*]\s+(.+)", lines[index].strip())
                if not item:
                    break
                bullet_items.append(
                    Paragraph(
                        f'<bullet color="#2E74B5">&bull;</bullet>'
                        f"{inline_markup(item.group(1))}",
                        styles["bullet"],
                    )
                )
                index += 1
            # These lists are compact enough to keep intact. This avoids
            # stranding a single continuation bullet at the top of a page.
            # If a body paragraph introduces the list, keep that lead-in with
            # the list as well.
            group: list[Flowable] = bullet_items
            if (
                story
                and isinstance(story[-1], Paragraph)
                and story[-1].style.name == styles["body"].name
            ):
                group = [story.pop(), *group]
            story.append(KeepTogether(group))
            continue

        numbered = re.fullmatch(r"(\d+)\.\s+(.+)", line)
        if numbered:
            flush_paragraph(buffer, story, styles["body"])
            number = html.escape(numbered.group(1))
            story.append(
                Paragraph(
                    f'<font name="{BASE_FONT_BOLD}" color="#2E74B5">{number}.</font> '
                    f"{inline_markup(numbered.group(2))}",
                    styles["number"],
                )
            )
            index += 1
            continue

        if line == "---":
            flush_paragraph(buffer, story, styles["body"])
            story.append(Spacer(1, 4))
            index += 1
            continue

        # Front-matter metadata was rendered in the masthead.
        if index < body_start:
            index += 1
            continue

        buffer.append(raw_line)
        index += 1

    flush_paragraph(buffer, story, styles["body"])
    return story


def build_pdf(source_path: Path, output_path: Path) -> None:
    markdown = source_path.read_text(encoding="utf-8")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    styles = make_styles()
    story = markdown_to_story(markdown, styles)

    document = SimpleDocTemplate(
        str(output_path),
        pagesize=LETTER,
        rightMargin=MARGIN,
        leftMargin=MARGIN,
        topMargin=MARGIN,
        bottomMargin=MARGIN,
        title="NextPlay Kanban - Technical Submission",
        author="Yash Ponnaganti",
        subject="Software Development Task Manager Assessment",
        creator="NextPlay assessment PDF generator",
        pageCompression=1,
    )
    document.build(story, canvasmaker=NumberedCanvas)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        type=Path,
        default=Path("docs/submission_content.md"),
        help="Markdown source file",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("output/pdf/yash_ponnaganti_task_manager_assessment.pdf"),
        help="Destination PDF",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    build_pdf(args.source.resolve(), args.output.resolve())
    print(args.output)


if __name__ == "__main__":
    main()
