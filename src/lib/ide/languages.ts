export interface LanguageConfig {
  id: string;
  name: string;
  version: string;
  judge0Id: number;
  extension: string;
  defaultFileName: string;
  monacoLanguage: string;
  category: 'popular' | 'system' | 'web' | 'scripting' | 'functional';
  isWeb?: boolean;
  template: string;
}

export const LANGUAGE_REGISTRY: LanguageConfig[] = [
  {
    id: 'python',
    name: 'Python',
    version: '3.12 (Judge0)',
    judge0Id: 71,
    extension: '.py',
    defaultFileName: 'main.py',
    monacoLanguage: 'python',
    category: 'popular',
    template: `# Python 3 Online Execution
import sys

def main():
    print("🚀 Hello from Python!")
    numbers = [x * 2 for x in range(1, 6)]
    print(f"Doubled numbers: {numbers}")

if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'cpp',
    name: 'C++',
    version: 'GCC 14.1.0',
    judge0Id: 105,
    extension: '.cpp',
    defaultFileName: 'main.cpp',
    monacoLanguage: 'cpp',
    category: 'popular',
    template: `// C++20 Online Execution
#include <iostream>
#include <vector>
#include <numeric>

int main() {
    std::cout << "⚡ Hello from C++ (GCC 14)!" << std::endl;
    std::vector<int> v = {10, 20, 30, 40, 50};
    int sum = std::accumulate(v.begin(), v.end(), 0);
    std::cout << "Vector sum: " << sum << std::endl;
    return 0;
}
`,
  },
  {
    id: 'c',
    name: 'C',
    version: 'GCC 14.1.0',
    judge0Id: 103,
    extension: '.c',
    defaultFileName: 'main.c',
    monacoLanguage: 'c',
    category: 'system',
    template: `/* C (GCC 14) Online Execution */
#include <stdio.h>

int main() {
    printf("⚙️ Hello from C (GCC 14)!\\n");
    for (int i = 1; i <= 5; ++i) {
        printf("Step %d: square = %d\\n", i, i * i);
    }
    return 0;
}
`,
  },
  {
    id: 'java',
    name: 'Java',
    version: 'OpenJDK 15.0.2',
    judge0Id: 62,
    extension: '.java',
    defaultFileName: 'Main.java',
    monacoLanguage: 'java',
    category: 'popular',
    template: `// Java Online Execution (Main class is required)
import java.util.*;

public class Main {
    public static void main(String[] args) {
        System.out.println("☕ Hello from Java (OpenJDK)!");
        List<String> items = Arrays.asList("Monaco", "xterm.js", "Judge0", "Docker");
        System.out.println("Built with: " + String.join(" -> ", items));
    }
}
`,
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    version: 'Node.js 20.17',
    judge0Id: 102,
    extension: '.js',
    defaultFileName: 'index.js',
    monacoLanguage: 'javascript',
    category: 'popular',
    template: `// Node.js JavaScript Execution
console.log("✨ Hello from JavaScript (Node.js)!");

const stats = {
  platform: process.platform,
  nodeVersion: process.version,
  timestamp: new Date().toISOString()
};

console.table(stats);
`,
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    version: '5.6.2',
    judge0Id: 101,
    extension: '.ts',
    defaultFileName: 'index.ts',
    monacoLanguage: 'typescript',
    category: 'popular',
    template: `// TypeScript Online Execution
interface User {
  id: number;
  name: string;
  role: string;
}

const user: User = {
  id: 1,
  name: "Developer",
  role: "Fullstack Architect"
};

console.log(\`🚀 Hello \${user.name} (\${user.role}) from TypeScript!\`);
`,
  },
  {
    id: 'rust',
    name: 'Rust',
    version: '1.85.0',
    judge0Id: 108,
    extension: '.rs',
    defaultFileName: 'main.rs',
    monacoLanguage: 'rust',
    category: 'system',
    template: `// Rust Online Execution
fn main() {
    println!("🦀 Hello from Rust!");
    let primes: Vec<u32> = vec![2, 3, 5, 7, 11, 13, 17, 19];
    let sum: u32 = primes.iter().sum();
    println!("Sum of first 8 primes: {}", sum);
}
`,
  },
  {
    id: 'go',
    name: 'Go',
    version: '1.23.5',
    judge0Id: 107,
    extension: '.go',
    defaultFileName: 'main.go',
    monacoLanguage: 'go',
    category: 'system',
    template: `// Go Online Execution
package main

import (
    "fmt"
    "time"
)

func main() {
    fmt.Println("🐹 Hello from Go (1.23)!")
    fmt.Println("Current Time:", time.Now().Format(time.RFC3339))
}
`,
  },
  {
    id: 'csharp',
    name: 'C#',
    version: 'Mono 6.6',
    judge0Id: 51,
    extension: '.cs',
    defaultFileName: 'Program.cs',
    monacoLanguage: 'csharp',
    category: 'popular',
    template: `// C# Online Execution
using System;
using System.Linq;

public class Program {
    public static void Main() {
        Console.WriteLine("💜 Hello from C# (Mono)!");
        var numbers = Enumerable.Range(1, 5).Select(x => x * 10);
        Console.WriteLine("Numbers: " + string.Join(", ", numbers));
    }
}
`,
  },
  {
    id: 'html',
    name: 'HTML5 / Web Application',
    version: 'HTML5 + CSS + JS',
    judge0Id: 0,
    extension: '.html',
    defaultFileName: 'index.html',
    monacoLanguage: 'html',
    category: 'web',
    isWeb: true,
    template: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Interactive Web App</title>
  <style>
    body {
      background: #0f172a;
      color: #f8fafc;
      font-family: system-ui, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
    }
    .card {
      background: #1e293b;
      padding: 2rem;
      border-radius: 1rem;
      box-shadow: 0 10px 25px rgba(0,0,0,0.5);
      border: 1px solid #334155;
      text-align: center;
      max-width: 420px;
    }
    h1 { color: #818cf8; margin-top: 0; }
    button {
      background: #6366f1;
      color: white;
      border: none;
      padding: 0.6rem 1.4rem;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    }
    button:hover { background: #4f46e5; }
    #counter { font-size: 2.5rem; font-weight: 800; color: #38bdf8; margin: 1rem 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>🚀 Live Web Preview</h1>
    <p>Edit HTML, CSS, or JS in Monaco and click Run to see updates instantly!</p>
    <div id="counter">0</div>
    <button onclick="increment()">Click Me</button>
  </div>
  <script>
    let count = 0;
    function increment() {
      count++;
      document.getElementById('counter').textContent = count;
      console.log('Button clicked, count is now:', count);
    }
  </script>
</body>
</html>
`,
  },
  {
    id: 'php',
    name: 'PHP',
    version: '8.3.11',
    judge0Id: 98,
    extension: '.php',
    defaultFileName: 'index.php',
    monacoLanguage: 'php',
    category: 'web',
    template: `<?php
// PHP Online Execution
echo "🐘 Hello from PHP " . phpversion() . "!\\n";
$arr = ['Fast', 'Dynamic', 'Modern'];
foreach ($arr as $val) {
    echo "- $val\\n";
}
`,
  },
  {
    id: 'ruby',
    name: 'Ruby',
    version: '3.0.1',
    judge0Id: 72,
    extension: '.rb',
    defaultFileName: 'main.rb',
    monacoLanguage: 'ruby',
    category: 'scripting',
    template: `# Ruby Online Execution
puts "💎 Hello from Ruby #{RUBY_VERSION}!"
languages = %w[Ruby Python JavaScript Rust Go]
puts "Sorted: " + languages.sort.join(", ")
`,
  },
  {
    id: 'kotlin',
    name: 'Kotlin',
    version: '1.3.70',
    judge0Id: 78,
    extension: '.kt',
    defaultFileName: 'Main.kt',
    monacoLanguage: 'kotlin',
    category: 'popular',
    template: `// Kotlin Online Execution
fun main() {
    println("🎯 Hello from Kotlin!")
    val numbers = listOf(1, 2, 3, 4, 5)
    val evens = numbers.filter { it % 2 == 0 }
    println("Even numbers: $evens")
}
`,
  },
  {
    id: 'swift',
    name: 'Swift',
    version: '5.2.3',
    judge0Id: 83,
    extension: '.swift',
    defaultFileName: 'main.swift',
    monacoLanguage: 'swift',
    category: 'popular',
    template: `// Swift Online Execution
import Foundation

print("🍎 Hello from Swift!")
let greetings = ["Hello", "Bonjour", "Hola", "Ciao"]
for g in greetings {
    print("- \(g)")
}
`,
  },
  {
    id: 'dart',
    name: 'Dart',
    version: '2.19.2',
    judge0Id: 90,
    extension: '.dart',
    defaultFileName: 'main.dart',
    monacoLanguage: 'dart',
    category: 'popular',
    template: `// Dart Online Execution
void main() {
  print('🎯 Hello from Dart 2.19!');
  var list = [10, 20, 30, 40];
  var total = list.reduce((a, b) => a + b);
  print('Total sum: $total');
}
`,
  },
  {
    id: 'r',
    name: 'R',
    version: '4.4.1',
    judge0Id: 99,
    extension: '.r',
    defaultFileName: 'script.r',
    monacoLanguage: 'r',
    category: 'scripting',
    template: `# R Online Execution
cat("📊 Hello from R!\\n")
v <- c(12, 15, 23, 42, 60)
cat("Mean:", mean(v), "\\n")
cat("Standard Deviation:", sd(v), "\\n")
`,
  },
  {
    id: 'sql',
    name: 'SQL (SQLite)',
    version: '3.27.2',
    judge0Id: 82,
    extension: '.sql',
    defaultFileName: 'query.sql',
    monacoLanguage: 'sql',
    category: 'scripting',
    template: `-- SQLite 3 Online Execution
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT);

INSERT INTO users (name, role) VALUES ('Alice', 'Architect');
INSERT INTO users (name, role) VALUES ('Bob', 'Lead Engineer');
INSERT INTO users (name, role) VALUES ('Charlie', 'AI Researcher');

SELECT * FROM users;
`,
  },
  {
    id: 'scala',
    name: 'Scala',
    version: '2.13.2',
    judge0Id: 81,
    extension: '.scala',
    defaultFileName: 'Main.scala',
    monacoLanguage: 'scala',
    category: 'functional',
    template: `// Scala Online Execution
object Main {
  def main(args: Array[String]): Unit = {
    println("🔴 Hello from Scala!")
    val list = List(1, 2, 3, 4, 5)
    println(s"Mapped list: \${list.map(_ * 3)}")
  }
}
`,
  },
  {
    id: 'perl',
    name: 'Perl',
    version: '5.28.1',
    judge0Id: 85,
    extension: '.pl',
    defaultFileName: 'script.pl',
    monacoLanguage: 'perl',
    category: 'scripting',
    template: `#!/usr/bin/perl
use strict;
use warnings;

print "🐪 Hello from Perl!\\n";
my @fruits = ("Apple", "Banana", "Cherry");
print join(" -> ", @fruits) . "\\n";
`,
  },
  {
    id: 'lua',
    name: 'Lua',
    version: '5.3.5',
    judge0Id: 64,
    extension: '.lua',
    defaultFileName: 'main.lua',
    monacoLanguage: 'lua',
    category: 'scripting',
    template: `-- Lua Online Execution
print("🌙 Hello from Lua!")
local table = { "Monaco", "xterm", "Judge0" }
for i, v in ipairs(table) do
    print(string.format("[%d] %s", i, v))
end
`,
  },
  {
    id: 'bash',
    name: 'Bash',
    version: '5.0.0',
    judge0Id: 46,
    extension: '.sh',
    defaultFileName: 'script.sh',
    monacoLanguage: 'shell',
    category: 'scripting',
    template: `#!/usr/bin/env bash
# Bash Script Execution
echo "🐚 Hello from Bash $BASH_VERSION!"
echo "System Host: $(hostname)"
echo "Date: $(date)"
for i in {1..5}; do
  echo "Iteration $i"
done
`,
  },
  {
    id: 'fortran',
    name: 'Fortran',
    version: 'GFortran 9.2.0',
    judge0Id: 59,
    extension: '.f90',
    defaultFileName: 'main.f90',
    monacoLanguage: 'fortran',
    category: 'system',
    template: `! Fortran Online Execution
program hello
  implicit none
  integer :: i, sum_val
  sum_val = 0
  print *, "📐 Hello from Fortran 90!"
  do i = 1, 10
    sum_val = sum_val + i
  end do
  print *, "Sum from 1 to 10 is:", sum_val
end program hello
`,
  },
  {
    id: 'haskell',
    name: 'Haskell',
    version: 'GHC 8.8.3',
    judge0Id: 61,
    extension: '.hs',
    defaultFileName: 'main.hs',
    monacoLanguage: 'haskell',
    category: 'functional',
    template: `-- Haskell Online Execution
main :: IO ()
main = do
  putStrLn "λ Hello from Haskell (GHC)!"
  let fibs = take 10 (0 : 1 : zipWith (+) fibs (tail fibs))
  putStrLn ("First 10 Fibonacci numbers: " ++ show fibs)
`,
  },
  {
    id: 'assembly',
    name: 'Assembly (NASM)',
    version: '2.14.02',
    judge0Id: 45,
    extension: '.asm',
    defaultFileName: 'main.asm',
    monacoLanguage: 'asm',
    category: 'system',
    template: `; Assembly (x86-64 NASM) Execution
section .data
    msg db '⚙️ Hello from x86_64 NASM Assembly!', 0xA
    len equ $ - msg

section .text
    global _start

_start:
    ; sys_write (rax=1, rdi=1, rsi=msg, rdx=len)
    mov rax, 1
    mov rdi, 1
    mov rsi, msg
    mov rdx, len
    syscall

    ; sys_exit (rax=60, rdi=0)
    mov rax, 60
    xor rdi, rdi
    syscall
`,
  },
  {
    id: 'clojure',
    name: 'Clojure',
    version: '1.10.1',
    judge0Id: 86,
    extension: '.clj',
    defaultFileName: 'main.clj',
    monacoLanguage: 'clojure',
    category: 'functional',
    template: `; Clojure Execution
(println "🍀 Hello from Clojure!")
(def numbers [1 2 3 4 5])
(println "Squares:" (map (fn [x] (* x x)) numbers))
`,
  },
  {
    id: 'elixir',
    name: 'Elixir',
    version: '1.9.4',
    judge0Id: 57,
    extension: '.ex',
    defaultFileName: 'main.ex',
    monacoLanguage: 'elixir',
    category: 'functional',
    template: `# Elixir Execution
defmodule Greeter do
  def run do
    IO.puts "💧 Hello from Elixir!"
    1..5 |> Enum.map(&(&1 * 10)) |> inspect() |> IO.puts()
  end
end

Greeter.run()
`,
  },
  {
    id: 'erlang',
    name: 'Erlang',
    version: 'OTP 22.2',
    judge0Id: 58,
    extension: '.erl',
    defaultFileName: 'main.erl',
    monacoLanguage: 'erlang',
    category: 'functional',
    template: `% Erlang Execution
-module(main).
-export([start/0]).

start() ->
    io:format("📞 Hello from Erlang OTP!~n"),
    halt(0).
`,
  },
];

export function findLanguage(keyOrExtension: string): LanguageConfig {
  const clean = (keyOrExtension || '').trim().toLowerCase().replace(/^\./, '');
  
  // Direct match by ID
  const byId = LANGUAGE_REGISTRY.find((l) => l.id === clean);
  if (byId) return byId;

  // Match by extension
  const byExt = LANGUAGE_REGISTRY.find((l) => l.extension.replace(/^\./, '') === clean);
  if (byExt) return byExt;

  // Match common aliases
  const aliasMap: Record<string, string> = {
    py: 'python',
    python3: 'python',
    cplusplus: 'cpp',
    'c++': 'cpp',
    cxx: 'cpp',
    cc: 'cpp',
    gcc: 'c',
    clang: 'c',
    cs: 'csharp',
    'c#': 'csharp',
    js: 'javascript',
    node: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    jsx: 'javascript',
    rs: 'rust',
    golang: 'go',
    htm: 'html',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    sqlite: 'sql',
    sqlite3: 'sql',
    rb: 'ruby',
    kt: 'kotlin',
    kts: 'kotlin',
    nasm: 'assembly',
    asm: 'assembly',
    f90: 'fortran',
    f95: 'fortran',
    hs: 'haskell',
  };

  const mappedId = aliasMap[clean];
  if (mappedId) {
    const found = LANGUAGE_REGISTRY.find((l) => l.id === mappedId);
    if (found) return found;
  }

  // Fallback to Python
  return LANGUAGE_REGISTRY[0];
}

