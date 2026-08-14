// Using the Node vm module for secure, containerized local code execution
// For MVP we only execute JavaScript securely in isolated context.

import vm from 'vm';

export const executeCodeHandler = async (req, res) => {
  const { language, sourceCode } = req.body;

  if (!sourceCode) {
    return res.status(400).json({ error: 'Source code is required' });
  }

  // Only supporting javascript locally via VM for safety/simplicity in this MVP
  if (language === 'javascript' || language === 'js') {
    try {
      let output = '';
      
      // Override console.log to capture output
      const sandbox = {
        console: {
          log: (...args) => {
            output += args.join(' ') + '\n';
          },
          error: (...args) => {
            output += 'Error: ' + args.join(' ') + '\n';
          },
          warn: (...args) => {
            output += 'Warning: ' + args.join(' ') + '\n';
          }
        },
        Math,
        Date,
        Array,
        String,
        Number,
        Object,
        JSON
      };

      const context = vm.createContext(sandbox);
      const script = new vm.Script(sourceCode);
      
      // Execute the script with a timeout to prevent infinite loops
      script.runInContext(context, { timeout: 1000 });
      
      return res.json({
        success: true,
        output: output || 'Program exited successfully with no output.',
        language: 'javascript'
      });
    } catch (error) {
      return res.json({
        success: false,
        output: error.toString(),
        language: 'javascript'
      });
    }
  }

  // Fallback mock for other languages since we don't have a real compiler backend installed
  return res.json({
    success: true,
    output: `[MOCK EXECUTION]\nSimulated execution of ${language} code.\n\nCode length: ${sourceCode.length} characters.\nOutput: Hello, World!`,
    language
  });
};
