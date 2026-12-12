import hashlib
import json
import os
import zipfile

ext_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
repo_root = os.path.abspath(os.path.join(ext_dir, ".."))
release_dir = os.path.join(repo_root, "release")
os.makedirs(release_dir, exist_ok=True)

dist_fx = os.path.join(ext_dir, "dist-firefox")
if not os.path.isdir(dist_fx):
    raise SystemExit("dist-firefox/ missing; run npm run build:firefox first.")


def read_manifest_version(path, label):
    try:
        with open(path, encoding="utf-8") as manifest_file:
            version = json.load(manifest_file).get("version")
    except (OSError, ValueError) as error:
        raise SystemExit(f"package-firefox: cannot read {label} ({path}): {error}")
    if not isinstance(version, str) or not version.strip():
        raise SystemExit(f"package-firefox: {label} has no version string: {path}")
    return version.strip()


# release/ keeps one archive per version (0.1.0, 0.1.1, 0.2.0), so the names
# must follow the version that is actually inside the package. A literal
# version here silently wrote the previous version's filename after a bump,
# overwriting the archive that was already uploaded.
source_version = read_manifest_version(os.path.join(ext_dir, "manifest.json"), "source manifest")
built_version = read_manifest_version(os.path.join(dist_fx, "manifest.json"), "built manifest")
if built_version != source_version:
    raise SystemExit(
        f"package-firefox: dist-firefox/ was built from version {built_version} but "
        f"extension/manifest.json is {source_version}; run npm run build:firefox again."
    )
version = built_version


def write_zip_and_sha(zip_path, entries):
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for abs_path, arc_name in sorted(entries, key=lambda x: x[1]):
            zf.write(abs_path, arc_name)
    h = hashlib.sha256()
    with open(zip_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    sha_path = zip_path + ".sha256"
    with open(sha_path, "w", encoding="utf-8") as f:
        f.write(f"{h.hexdigest()}  {os.path.basename(zip_path)}\n")
    print(f"{os.path.basename(zip_path)}: {os.path.getsize(zip_path)} bytes, sha256={h.hexdigest()}")

# 1. Binary / unpacked Firefox package
bin_entries = []
for root, _, files in os.walk(dist_fx):
    for fn in files:
        abs_p = os.path.join(root, fn)
        rel_p = os.path.relpath(abs_p, dist_fx).replace("\\", "/")
        bin_entries.append((abs_p, rel_p))

write_zip_and_sha(os.path.join(release_dir, f"tathabbut-firefox-{version}.zip"), bin_entries)

# 2. Clean source package for AMO review
EXCLUDE_DIRS = {"node_modules", "dist", "dist-firefox", ".git", "artifacts"}
src_entries = []
for root, dirs, files in os.walk(ext_dir):
    dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
    for fn in files:
        abs_p = os.path.join(root, fn)
        rel_p = os.path.relpath(abs_p, ext_dir).replace("\\", "/")
        src_entries.append((abs_p, rel_p))

write_zip_and_sha(os.path.join(release_dir, f"tathabbut-firefox-source-{version}.zip"), src_entries)
