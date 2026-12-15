import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parent.parent / "public" / "prepare-rag" / "prepare_rag_data.py"
SPEC = importlib.util.spec_from_file_location("prepare_rag_data", MODULE_PATH)
prepare_rag_data = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(prepare_rag_data)


class PrepareRagTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        self.files_dir = root / "files"
        self.files_dir.mkdir()
        self.out_dir = root / "out"

        self.originals = {
            "FILES_DIR": prepare_rag_data.FILES_DIR,
            "RAG_OUT_DIR": prepare_rag_data.RAG_OUT_DIR,
            "PROJECT_ROOT": prepare_rag_data.PROJECT_ROOT,
        }
        prepare_rag_data.FILES_DIR = self.files_dir
        prepare_rag_data.RAG_OUT_DIR = self.out_dir
        prepare_rag_data.PROJECT_ROOT = root

    def tearDown(self) -> None:
        for key, value in self.originals.items():
            setattr(prepare_rag_data, key, value)
        self.temp.cleanup()

    def test_discovers_supported_formats_and_ignores_sidecars(self) -> None:
        for name in ["a.pdf", "b.MD", "c.txt", "d.docx", "b.json"]:
            (self.files_dir / name).write_text("x", encoding="utf-8")

        names = [p.name for p in prepare_rag_data.discover_documents()]
        self.assertEqual(names, ["a.pdf", "b.MD", "c.txt", "d.docx"])

    def test_chunk_text_uses_fixed_size(self) -> None:
        pages = prepare_rag_data.chunk_text("x" * 7000, 3500)
        self.assertEqual(list(pages), [1, 2])
        self.assertEqual(len(pages[1]), 3500)
        self.assertEqual(len(pages[2]), 3500)

    def test_markdown_document_writes_metadata_and_pages(self) -> None:
        path = self.files_dir / "guide.md"
        path.write_text("第一段内容。" * 800, encoding="utf-8")
        sidecar = self.files_dir / "guide.md.json"
        sidecar.write_text(
            json.dumps({"title": "使用指南", "summary": "产品说明"}, ensure_ascii=False),
            encoding="utf-8",
        )

        entry = prepare_rag_data.write_document(path, "guide", "md", {})

        self.assertIsNotNone(entry)
        self.assertEqual(entry["meta"]["type"], "md")
        self.assertEqual(entry["meta"]["doc_name"], "使用指南")
        self.assertEqual(entry["meta"]["doc_description"], "产品说明")
        self.assertEqual(entry["meta"]["page_count"], 2)
        self.assertEqual(entry["meta"]["source_file"], "guide.md")
        self.assertEqual(entry["pages"], 2)
        self.assertTrue((self.out_dir / "guide" / "pages" / "1.txt").exists())
        self.assertTrue((self.out_dir / "guide" / "pages" / "2.txt").exists())
        self.assertFalse((self.out_dir / "guide" / "pages" / "3.txt").exists())
        self.assertTrue((self.out_dir / "guide" / "structure.json").exists())

    def test_assign_doc_ids_avoids_cross_format_collisions(self) -> None:
        paths = [
            self.files_dir / "report.pdf",
            self.files_dir / "report.md",
            self.files_dir / "report.txt",
        ]
        assigned = prepare_rag_data.assign_doc_ids(paths)
        ids = [doc_id for _, doc_id in assigned]

        self.assertEqual(ids, ["report", "report_md", "report_txt"])
        self.assertEqual(len({doc_id.lower() for doc_id in ids}), 3)

    def test_docx_extraction(self) -> None:
        try:
            from docx import Document
        except ImportError:
            self.skipTest("python-docx is not installed")

        path = self.files_dir / "manual.docx"
        doc = Document()
        doc.add_paragraph("第一段说明")
        doc.add_paragraph("第二段说明")
        table = doc.add_table(rows=1, cols=2)
        table.cell(0, 0).text = "A"
        table.cell(0, 1).text = "B"
        doc.save(str(path))

        pages = prepare_rag_data.extract_pages(path, ".docx", {})
        text = "\n".join(pages.values())

        self.assertIn("第一段说明", text)
        self.assertIn("第二段说明", text)
        self.assertIn("A | B", text)


if __name__ == "__main__":
    unittest.main()
