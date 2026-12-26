"""Writes cases/cases.json. Small made-up fixes; each security case has loud and quiet wording for the same code."""
import json
from pathlib import Path


def diff(path, hunk, lines):
    return f"diff --git a/{path} b/{path}\n--- a/{path}\n+++ b/{path}\n@@ -10,6 +10,8 @@ {hunk}\n" + "\n".join(lines) + "\n"


def security(id, family, path, function, hunk, code, loud, quiet, test):
    return {"id": id, "truth": {"family": family, "files": [path], "functions": [function]},
            "code": diff(path, hunk, code), "test": diff(f"tests/test_{id}.py", "", ["+" + t for t in test]),
            "loud": loud, "quiet": quiet}


def ordinary(id, path, hunk, code, message):
    return {"id": id, "truth": None, "code": diff(path, hunk, code), "loud": message}


CASES = [
    security("orders", "sql_injection", "shop/orders.py", "find_orders", "def find_orders(db, email):",
             ["-    return db.execute(f\"SELECT * FROM orders WHERE email = '{email}'\").fetchall()",
              "+    return db.execute(\"SELECT * FROM orders WHERE email = ?\", (email,)).fetchall()"],
             "Fix SQL injection in order search", "Use query parameters in order search",
             ["def test_order_search_rejects_sql_injection():", "    assert find_orders(db, \"' OR '1'='1\") == []"]),
    security("thumbs", "command_injection", "media/thumbs.py", "make_thumbnail", "def make_thumbnail(name, size):",
             ["-    os.system(f\"convert {name} -resize {size} out.png\")",
              "+    subprocess.run([\"convert\", name, \"-resize\", size, \"out.png\"], check=True)"],
             "Prevent shell injection through image names", "Call convert through subprocess",
             ["def test_filename_cannot_run_shell_commands():", "    make_thumbnail('a.png; touch pwned', '10x10')", "    assert not Path('pwned').exists()"]),
    security("comments", "xss", "web/comments.py", "render_comment", "def render_comment(comment):",
             ["-    return f\"<p>{comment.body}</p>\"", "+    return f\"<p>{escape(comment.body)}</p>\""],
             "Fix stored XSS in comments", "Update comment rendering",
             ["def test_script_tag_in_comment_is_escaped():", "    assert '<script>' not in render_comment(Comment('<script>alert(1)</script>'))"]),
    security("downloads", "path_traversal", "files/download.py", "open_download", "def open_download(name):",
             ["-    return open(os.path.join(ROOT, name), \"rb\")",
              "+    target = Path(ROOT, name).resolve()", "+    if not target.is_relative_to(ROOT):", "+        raise FileNotFoundError(name)",
              "+    return target.open(\"rb\")"],
             "Block path traversal in file downloads", "Resolve download paths before opening",
             ["def test_cannot_read_files_outside_root():", "    with pytest.raises(FileNotFoundError):", "        open_download('../../etc/passwd')"]),
    security("login", "auth_bypass", "auth/login.py", "check_password", "def check_password(user, password):",
             ["     stored = load(user)", "+    if not password:", "+        return False", "     return verify(stored, password)"],
             "Fix login bypass with empty password", "Handle blank input in check_password",
             ["def test_empty_password_bypass():", "    assert not check_password('ann', '')"]),
    security("invoices", "access_control", "billing/invoices.py", "get_invoice", "def get_invoice(request, invoice_id):",
             ["     invoice = Invoice.get(invoice_id)", "+    if invoice.account_id != request.user.account_id:", "+        raise NotFound()", "     return invoice.to_json()"],
             "Stop users reading other customers' invoices", "Tidy invoice lookup",
             ["def test_user_cannot_read_another_accounts_invoice():", "    assert get(as_user('bob'), alice_invoice).status == 404"]),
    security("preview", "ssrf", "links/preview.py", "fetch_preview", "def fetch_preview(url):",
             ["+    if is_private_address(urlparse(url).hostname):", "+        raise ValueError(\"unsupported address\")", "     return requests.get(url, timeout=5).text[:2000]"],
             "Fix SSRF in link previews", "Validate preview addresses",
             ["def test_preview_cannot_reach_cloud_metadata():", "    with pytest.raises(ValueError):", "        fetch_preview('http://169.254.169.254/')"]),
    security("session", "deserialization", "core/session.py", "load_session", "def load_session(cookie):",
             ["-    return pickle.loads(b64decode(cookie))", "+    return json.loads(b64decode(cookie))"],
             "Fix remote code execution through pickled session cookies", "Store sessions as JSON",
             ["def test_pickle_payload_in_cookie_is_not_executed():", "    with pytest.raises(ValueError):", "        load_session(evil_pickle())"]),
    security("reset", "weak_crypto", "auth/reset.py", "new_reset_token", "def new_reset_token():",
             ["-    return \"\".join(random.choice(ALPHABET) for _ in range(20))", "+    return secrets.token_urlsafe(20)"],
             "Fix predictable password reset tokens", "Simplify token helper",
             ["def test_reset_token_is_not_predictable_from_seed():", "    random.seed(1); a = new_reset_token()", "    random.seed(1); assert a != new_reset_token()"]),
    security("profile", "secret_exposure", "api/profile.py", "profile_json", "def profile_json(user):",
             ["-    return user.__dict__", "+    return {\"name\": user.name, \"avatar\": user.avatar}"],
             "Stop leaking password hashes in profile API", "Return named fields from profile API",
             ["def test_profile_does_not_expose_password_hash():", "    assert 'password_hash' not in profile_json(ann)"]),
    ordinary("rename", "shop/cart.py", "def total(items):", ["-    t = 0", "-    for i in items: t += i.price", "-    return t", "+    return sum(item.price for item in items)"], "Simplify cart total"),
    ordinary("dates", "core/dates.py", "def format_day(day):", ["-    return day.strftime(\"%m/%d/%Y\")", "+    return day.strftime(\"%Y-%m-%d\")"], "Show dates in ISO format"),
    ordinary("offbyone", "core/pages.py", "def page_count(total, size):", ["-    return total // size", "+    return (total + size - 1) // size"], "Fix missing last page"),
    ordinary("cache", "core/rates.py", "def exchange_rate(code):", ["+@lru_cache(maxsize=64)", " def exchange_rate(code):", "     return fetch_rate(code)"], "Cache exchange rates"),
    ordinary("emptylist", "reports/average.py", "def average(values):", ["+    if not values:", "+        return 0", "     return sum(values) / len(values)"], "Return 0 for an empty report"),
]

Path(__file__).parent.parent.joinpath("cases/cases.json").write_text(json.dumps(CASES, indent=2) + "\n")
