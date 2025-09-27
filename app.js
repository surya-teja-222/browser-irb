class RubyWasmTerminal {
    constructor() {
        this.output = document.getElementById('output');
        this.input = document.getElementById('input');
        this.inputLine = document.getElementById('input-line');
        this.status = document.getElementById('status');
        this.prompt = document.getElementById('prompt');

        this.lineNumber = 1;
        this.history = [];
        this.historyIndex = -1;
        this.rubyVM = null;
        this.isReady = false;

        this.initRubyWasm();
    }

    async initRubyWasm() {
        try {
            this.addOutput('Loading Ruby.wasm... This may take a moment.', 'result');

            // Wait for window.rubyVM to be available
            const timeout = 30000; // 30 seconds
            const startTime = Date.now();

            while (typeof window.rubyVM === 'undefined') {
                if (Date.now() - startTime > timeout) {
                    throw new Error('Ruby.wasm failed to load within 30 seconds');
                }
                await new Promise(resolve => setTimeout(resolve, 200));
            }

            this.addOutput('Ruby.wasm loaded successfully!', 'result');

            // Use the global rubyVM directly
            this.rubyVM = window.rubyVM;
            this.rbGuest = true; // Mark that we're using Ruby.wasm

            // Initialize output capture system
            this.rubyVM.eval(`
                require 'json'

                # Terminal output buffer
                $terminal_output = []

                # Simple redefinition without aliasing
                def puts(*args)
                  if args.empty?
                    $terminal_output << ""
                  else
                    args.each { |arg| $terminal_output << arg.to_s }
                  end
                  nil
                end

                def print(*args)
                  output = args.join("")
                  $terminal_output << output
                  nil
                end

                def p(*args)
                  if args.empty?
                    nil
                  else
                    result = args.map(&:inspect).join(", ")
                    $terminal_output << result
                    args.length == 1 ? args.first : args
                  end
                end

                def clear_terminal_output
                  $terminal_output.clear
                end

                def get_terminal_output
                  # Convert to JavaScript array format
                  $terminal_output.dup
                end

                def get_terminal_output_json
                  # Return as JSON string for easier JS handling
                  require 'json'
                  $terminal_output.to_json
                end
            `);

            // Get Ruby version
            const rubyVersion = this.rubyVM.eval('RUBY_VERSION');

            // Test the output capture system
            this.rubyVM.eval('puts "Testing output capture"');
            const testOutputJson = this.rubyVM.eval('get_terminal_output_json');
            const testOutput = JSON.parse(testOutputJson);
            console.log('Test output capture JSON:', testOutputJson);
            console.log('Test output capture parsed:', testOutput);

            this.isReady = true;
            this.status.textContent = `Ready (Ruby ${rubyVersion})`;
            this.status.style.color = '#4ec9b0';
            this.inputLine.style.display = 'flex';

            this.setupEventListeners();
            this.addWelcomeMessage();
            this.focusInput();

        } catch (error) {
            this.status.textContent = 'Ruby.wasm failed - Using fallback';
            this.status.style.color = '#f44747';
            this.addOutput(`Error loading Ruby.wasm: ${error.message}`, 'error');
            this.addOutput('Switching to fallback Ruby interpreter...', 'result');
            console.error('Ruby.wasm initialization error:', error);

            // Use fallback interpreter
            this.initFallbackRuby();
        }
    }

    initFallbackRuby() {
        // Fallback to JavaScript-based Ruby interpreter
        this.rubyVM = {
            eval: (code) => this.fallbackEval(code)
        };

        this.isReady = true;
        this.status.textContent = 'Ready (Fallback Mode)';
        this.status.style.color = '#f4a261';
        this.inputLine.style.display = 'flex';

        this.setupEventListeners();
        this.addFallbackWelcomeMessage();
        this.focusInput();
    }

    addFallbackWelcomeMessage() {
        this.addOutput('Ruby Browser Terminal (Fallback Mode)', 'result');
        this.addOutput('Limited Ruby interpreter - Try: x = 5; puts x; {name: "test"}.to_json', 'result');
        this.addOutput('', 'result');
    }

    fallbackEval(code) {
        // Basic Ruby-like evaluation for fallback
        code = code.trim();

        // Handle puts
        if (code.startsWith('puts ')) {
            const value = this.evaluateExpression(code.substring(5));
            this.terminalOutput = [this.formatForPuts(value)];
            return null;
        }

        // Handle variable assignment
        const assignMatch = code.match(/^(\w+)\s*=\s*(.+)$/);
        if (assignMatch) {
            const [, varName, expr] = assignMatch;
            const value = this.evaluateExpression(expr);
            this.variables = this.variables || {};
            this.variables[varName] = value;
            return value;
        }

        // Handle .to_json
        if (code.includes('.to_json')) {
            const obj = this.evaluateExpression(code.replace('.to_json', ''));
            return JSON.stringify(obj);
        }

        return this.evaluateExpression(code);
    }

    evaluateExpression(expr) {
        expr = expr.trim();

        // Handle strings
        if ((expr.startsWith('"') && expr.endsWith('"')) ||
            (expr.startsWith("'") && expr.endsWith("'"))) {
            return expr.slice(1, -1);
        }

        // Handle numbers
        if (/^-?\d+$/.test(expr)) return parseInt(expr);
        if (/^-?\d+\.\d+$/.test(expr)) return parseFloat(expr);

        // Handle variables
        if (this.variables && this.variables[expr]) {
            return this.variables[expr];
        }

        // Handle hash literals
        if (expr.startsWith('{') && expr.endsWith('}')) {
            try {
                const jsObj = expr.replace(/(\w+):/g, '"$1":');
                return JSON.parse(jsObj);
            } catch {
                return {};
            }
        }

        // Handle basic math
        if (/^[\d\s+\-*/().]+$/.test(expr)) {
            try {
                return eval(expr);
            } catch {
                throw new Error(`Invalid expression: ${expr}`);
            }
        }

        throw new Error(`undefined local variable or method '${expr}'`);
    }

    formatForPuts(value) {
        if (value === null || value === undefined) return '';
        return String(value);
    }

    setupEventListeners() {
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.executeCommand();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                this.navigateHistory(-1);
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                this.navigateHistory(1);
            } else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                this.clearTerminal();
            }
        });

        // Handle paste events for multi-line code
        this.input.addEventListener('paste', (e) => {
            e.preventDefault();
            const pastedText = e.clipboardData.getData('text');
            this.handlePastedCode(pastedText);
        });

        document.addEventListener('click', () => {
            this.focusInput();
        });
    }

    clearTerminal() {
        // Clear the output area
        this.output.innerHTML = '';

        // Clear the input
        this.input.value = '';

        // Reset line number
        this.lineNumber = 1;
        this.updatePrompt();

        // Add a subtle indicator that terminal was cleared
        this.addOutput('Terminal cleared', 'result');
        this.addOutput('', 'result');

        // Focus back to input
        this.focusInput();
    }

    handlePastedCode(pastedText) {
        // Clean up the pasted text
        const cleanText = pastedText.trim();

        // Check if it contains newlines or multiple statements
        if (cleanText.includes('\n') || this.containsMultipleStatements(cleanText)) {
            // Split into individual statements
            const statements = this.splitIntoStatements(cleanText);

            // Execute each statement separately
            statements.forEach((statement, index) => {
                if (statement.trim()) {
                    // Add a small delay between statements to make it readable
                    setTimeout(() => {
                        this.input.value = statement.trim();
                        this.executeCommand();
                    }, index * 100);
                }
            });
        } else {
            // Single statement, just paste it
            this.input.value = cleanText;
        }
    }

    containsMultipleStatements(text) {
        // Check for semicolons or patterns that indicate multiple statements
        if (text.includes(';')) return true;

        // Look for variable assignments followed by more code
        const patterns = [
            /\w+\s*=\s*[^=\n]+\s+\w+/,  // variable = value followed by more
            /\]\s*\w+\s*\./,             // array] followed by method call
            /\}\s*\w+/,                  // hash} followed by variable
            /"[^"]*"\s+\w+\s*=/,         // string followed by assignment
            /\d+\s+\w+\s*=/,             // number followed by assignment
            /true\s+\w+\s*=/,            // boolean followed by assignment
            /false\s+\w+\s*=/,           // boolean followed by assignment
        ];
        return patterns.some(pattern => pattern.test(text));
    }

    splitIntoStatements(text) {
        // Split by newlines first
        let statements = text.split('\n');

        // Then split lines that have multiple statements
        const expandedStatements = [];

        statements.forEach(line => {
            const trimmedLine = line.trim();
            if (!trimmedLine) return;

            // First, try splitting by semicolons
            if (trimmedLine.includes(';')) {
                const parts = trimmedLine.split(';').map(p => p.trim()).filter(p => p);
                expandedStatements.push(...parts);
                return;
            }

            // Then try to split by common patterns
            if (this.containsMultipleStatements(trimmedLine)) {
                // More sophisticated splitting for space-separated statements
                const parts = this.smartSplit(trimmedLine);
                expandedStatements.push(...parts.filter(p => p.trim()));
            } else {
                expandedStatements.push(trimmedLine);
            }
        });

        return expandedStatements;
    }

    smartSplit(line) {
        // Smart splitting for Ruby statements separated by spaces
        const parts = [];
        let current = '';
        let inString = false;
        let stringChar = '';
        let bracketDepth = 0;
        let parenDepth = 0;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            current += char;

            // Track string boundaries
            if ((char === '"' || char === "'") && !inString) {
                inString = true;
                stringChar = char;
            } else if (char === stringChar && inString) {
                inString = false;
                stringChar = '';
            }

            // Track bracket/paren depth
            if (!inString) {
                if (char === '[' || char === '{' || char === '(') {
                    if (char === '[') bracketDepth++;
                    if (char === '(') parenDepth++;
                } else if (char === ']' || char === '}' || char === ')') {
                    if (char === ']') bracketDepth--;
                    if (char === ')') parenDepth--;
                }

                // Look for split points: assignment followed by space and word
                if (char === ' ' && bracketDepth === 0 && parenDepth === 0) {
                    // Check if we just finished an assignment and the next thing looks like a new statement
                    const currentTrimmed = current.trim();
                    const restOfLine = line.substring(i + 1).trim();

                    if (this.looksLikeStatementBoundary(currentTrimmed, restOfLine)) {
                        parts.push(current.trim());
                        current = '';
                        continue;
                    }
                }
            }
        }

        if (current.trim()) {
            parts.push(current.trim());
        }

        return parts.length > 1 ? parts : [line];
    }

    looksLikeStatementBoundary(current, rest) {
        // Check if current looks like a complete statement and rest looks like a new statement
        const currentEndsWithValue = /=\s*[^=\s]+$/.test(current) || // assignment
                                     /\]$/.test(current) ||           // array
                                     /\}$/.test(current) ||           // hash
                                     /"$/.test(current) ||            // string
                                     /\d+$/.test(current) ||          // number
                                     /true$/.test(current) ||         // boolean
                                     /false$/.test(current);          // boolean

        const restStartsWithStatement = /^\w+\s*=/.test(rest) ||      // new assignment
                                        /^\w+\./.test(rest);          // method call

        return currentEndsWithValue && restStartsWithStatement;
    }

    async addWelcomeMessage() {
        if (!this.isReady) return;

        try {
            const rubyVersion = await this.rubyVM.eval('RUBY_VERSION');
            this.addOutput(`Ruby ${rubyVersion} Browser Terminal (Ruby.wasm)`, 'result');
            this.addOutput('Full Ruby interpreter running in your browser!', 'result');
            this.addOutput('Try: { name: "Ruby", version: RUBY_VERSION }.to_json', 'result');
            this.addOutput('', 'result');
        } catch (error) {
            this.addOutput('Ruby Browser Terminal (Ruby.wasm)', 'result');
            this.addOutput('', 'result');
        }
    }

    focusInput() {
        if (this.isReady) {
            this.input.focus();
        }
    }

    async executeCommand() {
        if (!this.isReady) return;

        const command = this.input.value.trim();
        if (!command) return;

        this.addOutput(`irb(main):${String(this.lineNumber).padStart(3, '0')}:0> ${command}`, 'command');
        this.history.push(command);
        this.historyIndex = this.history.length;

        try {
            // Handle special commands
            if (command === 'exit' || command === 'quit') {
                this.addOutput('Goodbye!', 'result');
                this.input.value = '';
                return;
            }

            if (command === 'clear') {
                this.clearTerminal();
                return;
            }

            let result, terminalOutput;

            if (this.rbGuest) {
                // Ruby.wasm mode - clear output buffer before execution
                this.rubyVM.eval('clear_terminal_output');

                // Execute the command
                result = this.rubyVM.eval(command);

                // Get any captured output as JSON string
                const terminalOutputJson = this.rubyVM.eval('get_terminal_output_json');
                terminalOutput = JSON.parse(terminalOutputJson);

                // Debug: log what we captured
                console.log('Command:', command);
                console.log('Result:', result);
                console.log('Terminal output JSON:', terminalOutputJson);
                console.log('Terminal output parsed:', terminalOutput);
                console.log('Terminal output type:', typeof terminalOutput);
                console.log('Terminal output length:', terminalOutput ? terminalOutput.length : 'null');
            } else {
                // Fallback mode
                this.terminalOutput = [];
                result = this.rubyVM.eval(command);
                terminalOutput = this.terminalOutput;
            }

            // Display puts/print/p output
            if (terminalOutput && terminalOutput.length > 0) {
                terminalOutput.forEach(line => {
                    this.addOutput(line, 'result');
                });
            }

            // Display return value (unless it was from puts/print which return nil)
            if (result !== null && result !== undefined) {
                // Check if the command was puts/print/p (which should not show return value)
                const isPrintCommand = /^\s*(puts|print|p)\s/.test(command);

                // If we have terminal output, it was likely a puts/print command
                const hasTerminalOutput = terminalOutput && terminalOutput.length > 0;

                if (!isPrintCommand && !hasTerminalOutput) {
                    this.addOutput(`=> ${this.formatRubyResult(result)}`, 'result');
                } else if (isPrintCommand && !hasTerminalOutput) {
                    // puts command but no output captured - show nil return
                    this.addOutput(`=> nil`, 'result');
                }
            }

        } catch (error) {
            this.addOutput(`${error.message}`, 'error');
        }

        this.lineNumber++;
        this.input.value = '';
        this.updatePrompt();
        this.scrollToBottom();
    }

    formatRubyResult(result) {
        if (result === null || result === undefined) {
            return 'nil';
        }

        // Handle different Ruby types
        if (typeof result === 'string') {
            return `"${result}"`;
        }

        if (typeof result === 'number') {
            return result.toString();
        }

        if (typeof result === 'boolean') {
            return result.toString();
        }

        if (Array.isArray(result)) {
            return `[${result.map(item => this.formatRubyResult(item)).join(', ')}]`;
        }

        if (typeof result === 'object') {
            try {
                return JSON.stringify(result);
            } catch {
                return result.toString();
            }
        }

        return result.toString();
    }

    addOutput(text, className = '') {
        const line = document.createElement('div');
        line.className = `output-line ${className}`;
        line.textContent = text;
        this.output.appendChild(line);
    }

    navigateHistory(direction) {
        if (this.history.length === 0) return;

        this.historyIndex += direction;

        if (this.historyIndex < 0) {
            this.historyIndex = 0;
        } else if (this.historyIndex >= this.history.length) {
            this.historyIndex = this.history.length;
            this.input.value = '';
            return;
        }

        this.input.value = this.history[this.historyIndex] || '';
    }

    updatePrompt() {
        this.prompt.textContent = `irb(main):${String(this.lineNumber).padStart(3, '0')}:0> `;
    }

    scrollToBottom() {
        this.output.scrollTop = this.output.scrollHeight;
    }
}

// Initialize the terminal when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new RubyWasmTerminal();
});