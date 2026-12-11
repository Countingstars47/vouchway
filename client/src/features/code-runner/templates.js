// Starter code for each language: read standard input, print to standard output.
export const TEMPLATES = {
  cpp: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Read the input with cin and print the answer with cout.

    return 0;
}
`,
  java: `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        // Read the input with in.readLine() and print the answer with System.out.println().

    }
}
`,
  python: `import sys

data = sys.stdin.read().split()
# data holds every word and number of the input, in order (as text).
# Print the answer with print().
`,
  javascript: `const input = require("fs").readFileSync(0, "utf8");
const lines = input.trim().split("\\n");
// lines[0] is the first line of the input. Print the answer with console.log().
`,
};

// Monaco's language id for each of ours.
export const EDITOR_LANGUAGE = { cpp: "cpp", java: "java", python: "python", javascript: "javascript" };
