import { validateProblemStatementRequest, generateProblemStatementService } from '../services/problemStatementService.js';

export const generateProblemStatement = async (req, res, next) => {
  try {
    const validatedInputs = validateProblemStatementRequest(req.body);
    const result = await generateProblemStatementService(validatedInputs);
    res.status(200).json({
      success: true,
      message: 'Problem statement generated successfully.',
      ...result
    });
  } catch (error) {
    next(error);
  }
};
