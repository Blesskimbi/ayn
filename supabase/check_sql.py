"""Structural sanity check for the migration SQL.

Not a parser — it catches the mistakes that actually bite in hand-written
migrations: unbalanced parens or dollar-quotes, statements missing a
terminator, and policy/grant bookkeeping.
"""
import io, os, re, glob

issues = []
summary = []

for path in sorted(glob.glob('supabase/migrations/*.sql')):
    src = io.open(path, encoding='utf-8').read()

    # Strip line comments and dollar-quoted bodies before counting parens,
    # since both legitimately contain unbalanced characters.
    no_comments = re.sub(r'--[^\n]*', '', src)
    bodies = re.findall(r'\$\$.*?\$\$', no_comments, flags=re.S)
    stripped = re.sub(r'\$\$.*?\$\$', "''", no_comments, flags=re.S)

    name = os.path.basename(path)

    if no_comments.count('$$') % 2:
        issues.append(f'{name}: odd number of $$ delimiters')

    opens, closes = stripped.count('('), stripped.count(')')
    if opens != closes:
        issues.append(f'{name}: paren mismatch ( {opens} vs ) {closes}')

    # Each non-empty statement should terminate.
    stmts = [s.strip() for s in stripped.split(';') if s.strip()]
    tail = stripped.rstrip()
    if tail and not tail.endswith(';'):
        issues.append(f'{name}: final statement missing semicolon')

    # Bookkeeping
    policies = re.findall(r'create policy\s+"([^"]+)"', src, flags=re.I)
    dupes = {p for p in policies if policies.count(p) > 1}
    if dupes:
        issues.append(f'{name}: duplicate policy names {sorted(dupes)}')

    # Every UPDATE policy must carry both using and with check.
    for block in re.findall(r'create policy\s+"([^"]+)"(.*?);', src, flags=re.I | re.S):
        pname, body = block
        if re.search(r'\bfor\s+update\b', body, flags=re.I):
            if 'using' not in body.lower() or 'with check' not in body.lower():
                issues.append(f'{name}: UPDATE policy "{pname}" missing using/with check')

    # auth.uid() should always be wrapped in a select for per-query caching.
    # Scan the comment-stripped copy: prose legitimately mentions auth.uid().
    for m in re.finditer(r'(?<!select )auth\.uid\(\)', no_comments):
        line = no_comments[:m.start()].count('\n') + 1
        ctx = no_comments.splitlines()[line - 1].strip()
        if '(select auth.uid())' not in ctx:
            issues.append(f'{name}:{line}: bare auth.uid() -> {ctx[:70]}')

    summary.append((name, len(stmts), len(policies), len(bodies)))

print(f"{'migration':<44}{'stmts':>7}{'policies':>10}{'fn bodies':>11}")
for n, s, p, b in summary:
    print(f'{n:<44}{s:>7}{p:>10}{b:>11}')

print()
if issues:
    print('ISSUES')
    for i in issues:
        print(' -', i)
else:
    print('No structural issues found.')
