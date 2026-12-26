import subprocess
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent / 'frontend'
NPM = ('npx', '--yes', 'npm@8.19.4')


def run(*args):
    subprocess.run([*NPM, *args], cwd=SOURCE, check=True)


if __name__ == '__main__':
    run('ci', '--ignore-scripts', '--no-audit', '--no-fund')
    run('run', 'check')
    run('run', 'build')
