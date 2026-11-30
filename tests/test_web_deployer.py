import gzip
import json

from TSUMUGI import web_deployer


def test_copy_json_files_includes_gene_modules(tmp_path):
    tempdir = tmp_path / ".tempdir"
    output_dir = tmp_path / "TSUMUGI-webapp"
    phenotype_dir = tempdir / "network" / "phenotype"
    gene_dir = tempdir / "network" / "genesymbol"
    gene_module_dir = tempdir / "network" / "genesymbol_modules"
    phenotype_dir.mkdir(parents=True)
    gene_dir.mkdir(parents=True)
    gene_module_dir.mkdir(parents=True)

    (phenotype_dir / "target_phenotype.json.gz").write_text("phenotype", encoding="utf-8")
    (gene_dir / "GeneA.json.gz").write_text("gene", encoding="utf-8")
    (gene_dir / "manifest.json").write_text("manifest", encoding="utf-8")
    (gene_module_dir / "GeneA.json.gz").write_text("module", encoding="utf-8")

    web_deployer._copy_json_files({"target phenotype"}, {"GeneA"}, tempdir, output_dir)

    assert (output_dir / "data" / "phenotype" / "target_phenotype.json.gz").read_text(encoding="utf-8") == "phenotype"
    assert (output_dir / "data" / "genesymbol" / "GeneA.json.gz").read_text(encoding="utf-8") == "gene"
    assert (output_dir / "data" / "genesymbol" / "manifest.json").read_text(encoding="utf-8") == "manifest"
    assert (output_dir / "data" / "genesymbol_modules" / "GeneA.json.gz").read_text(encoding="utf-8") == "module"


def test_select_targetted_genes_unions_gene_and_gene_list_symbols(tmp_path):
    webapp_dir = tmp_path / "webapp"
    webapp_dir.mkdir()
    (webapp_dir / "available_gene_symbols.txt").write_text("GeneA\n", encoding="utf-8")
    (webapp_dir / "available_gene_list_symbols.txt").write_text("GeneA\nGeneB\n", encoding="utf-8")

    assert web_deployer.select_targetted_genes(tmp_path) == {"GeneA", "GeneB"}


def test_copy_directories_includes_hypothesis_page_and_data(tmp_path):
    output_dir = tmp_path / "TSUMUGI-webapp"

    web_deployer._copy_directories(output_dir)

    assert (output_dir / "hypothesis.html").is_file()
    assert (output_dir / "js" / "hypothesis.js").is_file()
    assert (output_dir / "js" / "hypothesisLevels.js").is_file()
    assert (output_dir / "css" / "hypothesis.css").is_file()

    levels = json.loads((output_dir / "data" / "hypothesis" / "levels.json").read_text(encoding="utf-8"))
    with gzip.open(output_dir / "data" / "hypothesis" / "cards.json.gz", "rt", encoding="utf-8") as handle:
        cards = json.load(handle)

    assert cards
    assert {"levels", "names", "parent"} <= set(levels)
    assert all(card["mp_term_id"] in levels["levels"] for card in cards)
