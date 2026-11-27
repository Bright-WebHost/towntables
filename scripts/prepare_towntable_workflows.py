import os
import re

n8n_dir = r"c:\brightmedia\towntable\n8n"

replacements = [
    ("https://alhnmwwbdydcgcgnwhqw.supabase.co", "https://wzxoccdgemzcfckluztk.supabase.co"),
    ("alhnmwwbdydcgcgnwhqw", "wzxoccdgemzcfckluztk"),
    ("9742175222", "8904015777"),
    ("919742175222", "918904015777"),
    ("Fried King", "Town Tables"),
    ("fried-king", "town-tables"),
    ("friedking", "towntable"),
    ("https://friedking.vercel.app", "https://towntable.vercel.app"),
]

for filename in os.listdir(n8n_dir):
    if not filename.endswith(".json"):
        continue
    filepath = os.path.join(n8n_dir, filename)
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    for old, new in replacements:
        content = content.replace(old, new)

    new_filename = filename.replace("fried-king-", "town-tables-")
    new_filepath = os.path.join(n8n_dir, new_filename)

    with open(new_filepath, "w", encoding="utf-8") as f:
        f.write(content)

    if new_filename != filename:
        os.remove(filepath)
    print(f"Processed: {filename} -> {new_filename}")
