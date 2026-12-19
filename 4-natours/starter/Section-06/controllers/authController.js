const crypto = require('crypto');
const { promisify } = require('util');
const jwt = require('jsonwebtoken');
const User = require('./../models/userModel');
const catchAsync = require('../utils/catchAsync');
const AppError = require('./../utils/appError');
const sendEmail = require('./../utils/email');

const signToken = id => {
  return jwt.sign({ id: id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRSE })
}

const createAndSendToken = (user, statusCode, res) => {
  const token = signToken(user._id)

  res.status(statusCode).json({
    status: 'success',
    token,
    data: {
      user
    },
  });
}

exports.signup = catchAsync(async (req, res, next) => {
  const newUser = await User.create({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    passwordConfirm: req.body.passwordConfirm,
    passwordChangedAt: req.body.passwordChangedAt,
    role: req.body.role
  })

  createAndSendToken(newUser, 201, res)

  // const token = signToken(newUser._id)

  // res.status(201).json({
  //   status: 'success',
  //   token,
  //   data: {
  //     user: newUser,
  //   },
  // });
});

exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  // 1- Check if Email and password exist.
  if (!email || !password) {
    return next(new AppError(`Please provide email and password`, 400))
  }

  // 2- Check if user exist and password is correct
  const user = await User.findOne({ email: email }).select('+password');
  // console.log(user);

  if (!user || !(await user.correctPassword(password, user.password))) {
    return next(new AppError(`Incorrect Email or password`, 401))
  }

  // 3- If everything is okay send token to the client 
  createAndSendToken(user, 200, res)

  // const token = signToken(user._id);
  // res.status(200).json({
  //   status: "success",
  //   token,
  // })

});

exports.protect = catchAsync(async (req, res, next) => {
  // 1- Getting the token and check of it's there
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError(`You are not logged in! please log in to get access`, 401))
  }

  // 2- Verification of the token
  const decoded = await promisify(jwt.verify)(token, process.env.JWT_SECRET);
  console.log("Token is:", decoded);

  // 3- Check if user still exists
  const freshUser = await User.findById(decoded.id)
  if (!freshUser) {
    return next(new AppError(`The token belonging to this token, is no longer exist`, 401));
  }

  // 4- Check if user change password after the token was issued
  if (freshUser.changePasswordAfter(decoded.iat)) {
    return next(new AppError(`User recently changed password! Please log in again`, 401))
  };

  // Grant Access to protected Route.
  req.user = freshUser;
  next()
})

exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    // roles is an Array ['admin', 'lead-guide']. role = 'user'
    if (!roles.includes(req.user.role)) {
      return next(new AppError(`You do not have permission to perform this action`, 403))
    }

    next()
  }
}

exports.forgetPassword = catchAsync(async (req, res, next) => {

  // 1- Get user based on posted email
  const user = await User.findOne({ email: req.body.email });

  if (!user) {
    return next(
      new AppError("There is no user with this email address", 404)
    );
  }

  // 2- Generate random reset token
  const resetToken = user.createPasswordResetToken();

  await user.save({ validateBeforeSave: false });

  // 3- Create reset URL
  const resetURL = `${req.protocol}://${req.get("host")}/api/v1/users/resetPassword/${resetToken}`;

  const message = `Forgot your password? Submit a PATCH request with your new password and passwordConfirm to: ${resetURL}.\nIf you didn't forget your password, please ignore this email!`;

  try {
    // 4- Send email
    sendEmail({
      email: user.email,
      subject: "Your password reset token (valid for 10 min)",
      message,
    });

    res.status(200).json({
      status: "success",
      message: "Token sent to email!",
    });

  } catch (err) {

    // 5- Reset token if email sending fails
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;

    await user.save({ validateBeforeSave: false });

    return next(
      new AppError("There was an error sending the email. Try again later!", 500)
    );
  }
});

exports.restPassword = catchAsync(async (req, res, next) => {
  // 1- Get user based on the token
  const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex')

  const user = await User.findOne({ passwordResetToken: hashedToken, passwordResetExpires: { $gt: Date.now() /** Ensure the password reset token has not expired yet. */ } })

  // 2- If token has not expired, and there is user, set the password
  if (!user) {
    return next(new AppError(`Token is invalid or has expired`, 400))
  };

  user.password = req.body.password;
  user.passwordConfirm = req.body.passwordConfirm;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  // 3- Update changePasswordAt property for the use

  // 4- Log the user in
  createAndSendToken(user, 200, res)


  // const token = signToken(user._id);

  // res.status(200).json({
  //   status: "success",
  //   token,
  // })

})

exports.updatePassword = catchAsync(async (req, res, next) => {
  // 1- Get user from collection
  const user = await User.findById(req.user.id).select('+password');

  // 2- Check if posted password is correct
  if (!(await user.correctPassword(req.body.passwordCurrent, user.password))) {
    return next(new AppError(`Your current password is wrong`, 401))
  }
  // 3- If so, update the password
  user.password = req.body.password;
  user.passwordConfirm = req.body.passwordConfirm;
  await user.save();
  // User.findByIdAndUpdate() will NOT work as intended

  // 4- Log user in, send JWT
  createAndSendToken(user, 200, res)
});